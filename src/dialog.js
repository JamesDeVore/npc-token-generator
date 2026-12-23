import { applyArt, hasTargets, previousArt, revertArt, sceneTokens } from './art.js';
import { MODULE_ID, PRESET_SETTING } from './constants.js';
import { actorDetails, MAX_DETAILS } from './context.js';
import { actorTypeChoices, createActorWithArt, placeToken, placeTokenOnly } from './create.js';
import { combinePrompt, MAX_USER_PROMPT, parsePresets } from './presets.js';
import { getActiveProvider } from './providers/index.js';
import { refLimit, sortRefs } from './refs.js';
import { generateImages, MAX_IMAGES, uploadImage, uploadTokenImage } from './relay.js';
import { defaultRefPaths } from './settings.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/**
 * NPC when the system has that type, else the first type in the list.
 * @param {{ type: string }[]} types
 * @returns {string|undefined}
 */
export const defaultActorType = (types) => types.find(({ type }) => type === 'npc')?.type ?? types[0]?.type;

/**
 * Token art wants a transparent background; a portrait on its own does not.
 * @param {{ prototype?: boolean, placed?: boolean }} applyTo
 * @returns {boolean}
 */
export const defaultTransparent = ({ prototype, placed }) => Boolean(prototype || placed);

/**
 * Logs the error and shows it to the user.
 * @param {Error} error
 * @param {string} [key] Translation key of a text with a `{message}` placeholder.
 */
function reportError(error, key = 'NPCTOKEN.Error.Failed') {
  console.error(`${MODULE_ID} |`, error);
  ui.notifications.error(game.i18n.format(key, { message: error.message }));
}

class GenerateArtDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: 'form',
    classes: [MODULE_ID],
    window: { icon: 'fa-solid fa-wand-magic-sparkles' },
    position: { width: 480 },
    form: { handler: GenerateArtDialog.#generate, closeOnSubmit: false },
    actions: {
      browse: GenerateArtDialog.#browse,
      currentArt: GenerateArtDialog.#useCurrentArt,
      removeRef: GenerateArtDialog.#removeRef,
      pick: GenerateArtDialog.#pick,
      revert: GenerateArtDialog.#revert,
    },
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/generate.hbs` } };

  // Null in create mode, until an image is picked.
  #actor;
  #name = '';
  #type = '';
  #isPlacing = false;
  #isTokenOnly = false;
  #prompt = '';
  // Editable, so users see and can trim what is sent to the provider.
  #details = '';
  // Empty means no style preset.
  #preset = '';
  #applyTo;
  // Undefined until the user ticks or unticks it; until then it follows the targets.
  #transparent;
  #images = [];
  #count = 2;
  #refs = [];
  // The running job: 'generate', 'apply' or 'revert'. Null when idle.
  #task = null;
  #isRefsOpen = false;

  constructor(actor, { fromToken = false } = {}) {
    // Foundry fills in {id} per window, so a dialog reopened by a failed apply cannot replace a newer one.
    super({ id: `${MODULE_ID}-{id}` });
    this.#actor = actor;
    this.#applyTo = { portrait: true, prototype: true, placed: fromToken };
    if (actor) this.#details = actorDetails(actor);
  }

  get title() {
    if (!this.#actor) return game.i18n.localize('NPCTOKEN.CreateToken');
    return game.i18n.format('NPCTOKEN.Dialog.Title', { name: this.#actor.name });
  }

  async _prepareContext() {
    const images = this.#images.map((image, index) => ({
      url: image.url,
      label: game.i18n.format('NPCTOKEN.Dialog.Option', { number: index + 1 }),
    }));
    const refs = this.#refs.map(({ url }, index) => ({
      url,
      label: game.i18n.format('NPCTOKEN.Dialog.Reference', { number: index + 1 }),
      removeLabel: game.i18n.format('NPCTOKEN.Dialog.RemoveReference', { number: index + 1 }),
    }));
    const isCreate = !this.#actor;
    const types = isCreate
      ? actorTypeChoices(game.documentTypes.Actor, CONFIG.Actor.typeLabels, (key) => game.i18n.localize(key))
      : [];
    return {
      id: this.id,
      isCreate,
      name: this.#name,
      types: types.map((choice) => ({ ...choice, isSelected: choice.type === (this.#type || defaultActorType(types)) })),
      hasScene: Boolean(canvas.scene),
      isPlacing: this.#isPlacing,
      canPlaceTokenOnly: Boolean(canvas.scene) && game.user.can('TOKEN_CREATE'),
      isTokenOnly: this.#isTokenOnly,
      refs,
      isRefsOpen: this.#isRefsOpen,
      hasRefSupport: this.#refLimit() > 0,
      prompt: this.#prompt,
      maxPrompt: MAX_USER_PROMPT,
      details: this.#details,
      maxDetails: MAX_DETAILS,
      counts: Array.from({ length: MAX_IMAGES }, (_, index) => ({ value: index + 1, isSelected: index + 1 === this.#count })),
      presets: this.#presets().map(({ name }) => ({ name, isSelected: name === this.#preset })),
      images,
      isBusy: Boolean(this.#task),
      isGenerating: this.#task === 'generate',
      isReverting: this.#task === 'revert',
      applyTo: this.#applyTo,
      hasTransparentSupport: getActiveProvider().capabilities.transparent,
      isTransparent: this.#isTransparent(),
      hasPlacedTokens: !isCreate && sceneTokens(canvas.scene, this.#actor).length > 0,
      canRevert: !isCreate && Boolean(previousArt(this.#actor)),
    };
  }

  async _onFirstRender(context, options) {
    await super._onFirstRender(context, options);
    // Not awaited: Foundry queues renders, so waiting here for the one that shows the images would deadlock.
    // Images are only here already when a failed apply reopens the dialog, which kept its references.
    if (!this.#images.length) this.#addDefaultRefs();
  }

  /** Attaches the GM's default reference images. */
  async #addDefaultRefs() {
    for (const path of defaultRefPaths()) await this.#addRefFromPath(path);
  }

  _onRender(context, options) {
    super._onRender(context, options);
    this.element.querySelector('input[type="file"]')
      ?.addEventListener('change', ({ target }) => this.#addRefs([...target.files]));
    // Rendering replaces the element, so remember whether it was open.
    this.element.querySelector('details.refs')
      ?.addEventListener('toggle', ({ target }) => { this.#isRefsOpen = target.open; });
    // Token-only hides the actor fields, so render again.
    this.element.elements.tokenOnly?.addEventListener('change', () => {
      this.#saveInputs();
      this.render();
    });
    const { transparent, prototype, placed } = this.element.elements;
    if (!transparent) return;
    transparent.addEventListener('change', () => { this.#transparent = transparent.checked; });
    for (const target of [prototype, placed]) target?.addEventListener('change', () => this.#followTargets());
  }

  /**
   * The style presets from the settings, read each time so edits show up at once.
   * @returns {{ name: string, prompt: string }[]}
   */
  #presets() {
    return parsePresets(game.settings.get(MODULE_ID, PRESET_SETTING));
  }

  /**
   * The user's choice, or the default for the ticked targets if they have not made one.
   * @returns {boolean}
   */
  #isTransparent() {
    return this.#transparent ?? defaultTransparent(this.#applyTo);
  }

  /** Updates the transparency checkbox after a target is ticked or unticked. */
  #followTargets() {
    this.#saveInputs();
    this.element.elements.transparent.checked = this.#isTransparent();
  }

  /**
   * How many references the active provider allows.
   * @returns {number}
   */
  #refLimit() {
    return refLimit(getActiveProvider().capabilities.maxRefs);
  }

  /**
   * Attaches the usable blobs, up to the limit, and warns about the rest.
   * @param {Blob[]} blobs
   */
  async #addRefs(blobs) {
    // The file picker and fetches can finish after the dialog was closed.
    if (!this.rendered) return;
    const limit = this.#refLimit();
    const { accepted, rejected, extra } = sortRefs(blobs, this.#refs.length, limit);
    if (rejected) ui.notifications.warn(game.i18n.format('NPCTOKEN.Error.RefRejected', { count: rejected }));
    if (extra) ui.notifications.warn(game.i18n.format('NPCTOKEN.Error.RefLimit', { limit }));
    this.#refs.push(...accepted.map((blob) => ({ blob, url: URL.createObjectURL(blob) })));
    this.#saveInputs();
    await this.render();
  }

  /**
   * Attaches an image from Foundry's files, or warns if it cannot be loaded.
   * @param {string} path
   */
  async #addRefFromPath(path) {
    let blob;
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      blob = await response.blob();
    } catch (error) {
      console.error(`${MODULE_ID} |`, error);
      return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.RefLoad'));
    }
    await this.#addRefs([blob]);
  }

  /** Copies the form into this dialog's fields. Rendering replaces the form, so call this first. */
  #saveInputs() {
    const { prompt, preset, count, portrait, prototype, placed } = this.element.elements;
    this.#prompt = prompt.value;
    this.#count = Number(count.value);
    if (this.element.elements.details) this.#details = this.element.elements.details.value;
    this.#preset = preset.value;
    // Create mode has a name, type and placement instead of targets.
    if (!this.#actor) {
      const { actorName, actorType, place, tokenOnly } = this.element.elements;
      this.#name = actorName.value;
      this.#isTokenOnly = Boolean(tokenOnly?.checked);
      // Hidden while token-only is ticked, so keep the last choice.
      if (actorType) this.#type = actorType.value;
      if (place) this.#isPlacing = place.checked;
      return;
    }
    this.#applyTo = { portrait: portrait.checked, prototype: prototype.checked, placed: Boolean(placed?.checked) };
  }

  /**
   * The ticked targets, with the actor's tokens on the current scene.
   * @returns {import('./art.js').ArtTargets}
   */
  #targets() {
    const { portrait, prototype, placed } = this.#applyTo;
    const scene = canvas.scene;
    return { portrait, prototype, scene, tokens: placed ? sceneTokens(scene, this.#actor) : [] };
  }

  _onClose(options) {
    super._onClose(options);
    // The dialog reopens if the apply fails, so keep everything until it is done.
    if (this.#task !== 'apply') this.#release();
  }

  /** Frees the images and references. Their object URLs hold memory until revoked. */
  #release() {
    this.#discardImages();
    for (const { url } of this.#refs) URL.revokeObjectURL(url);
    this.#refs = [];
  }

  /** Frees the generated images. */
  #discardImages() {
    for (const { url } of this.#images) URL.revokeObjectURL(url);
    this.#images = [];
  }

  /**
   * Runs one job at a time, showing the busy state and reporting failures.
   * @param {'generate'|'revert'} task
   * @param {() => Promise<void>} job
   */
  async #run(task, job) {
    if (this.#task) return;
    this.#saveInputs();
    this.#task = task;
    await this.render();
    try {
      await job();
    } catch (error) {
      reportError(error);
    } finally {
      this.#task = null;
      await this.render();
    }
  }

  /**
   * Closes at once so the user can carry on, and reopens with the images intact if the job fails.
   * @param {() => Promise<void>} job
   */
  async #applyInBackground(job) {
    if (this.#task) return;
    this.#saveInputs();
    this.#task = 'apply';
    ui.notifications.info(game.i18n.localize('NPCTOKEN.Applying'));
    await this.close();
    try {
      await job();
      this.#release();
    } catch (error) {
      reportError(error);
      this.#task = null;
      await this.render({ force: true });
    }
  }

  /**
   * Form handler: generates images from what the user entered.
   * @this {GenerateArtDialog}
   * @param {SubmitEvent} event
   * @param {HTMLFormElement} form
   * @param {FormDataExtended} formData
   */
  static async #generate(event, form, formData) {
    const prompt = formData.object.prompt.trim();
    // The sheet details alone are enough to work from.
    const details = formData.object.details?.trim() ?? '';
    if (!prompt && !details) return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.EmptyPrompt'));
    await this.#run('generate', async () => {
      // The provider setting may have changed since the references were attached.
      const refs = this.#refs.slice(0, this.#refLimit()).map(({ blob }) => blob);
      const transparent = Boolean(getActiveProvider().capabilities.transparent && this.#isTransparent());
      const style = this.#presets().find(({ name }) => name === this.#preset)?.prompt;
      const tokenOnly = !this.#actor && this.#isTokenOnly;
      // A new token has no sheet yet, only the name typed in the form.
      const name = this.#name.trim();
      const sheet = !this.#actor && name ? `Name: ${name}` : details;
      const request = { actorId: this.#actor?.id, tokenOnly, n: this.#count, prompt: combinePrompt(prompt, style, sheet, refs.length > 0), refs, transparent };
      const blobs = await generateImages(request);
      this.#discardImages();
      this.#images = blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }));
    });
  }

  /**
   * Lets the user pick a reference image from Foundry's files.
   * @this {GenerateArtDialog}
   */
  static async #browse() {
    const Picker = foundry.applications.apps.FilePicker.implementation;
    await new Picker({ type: 'image', callback: (path) => this.#addRefFromPath(path) }).render({ force: true });
  }

  /**
   * Attaches the actor's portrait as a reference, unless it is the default icon.
   * @this {GenerateArtDialog}
   */
  static async #useCurrentArt() {
    const { img } = this.#actor;
    if (!img || img === CONST.DEFAULT_TOKEN) {
      return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.NoArt'));
    }
    await this.#addRefFromPath(img);
  }

  /**
   * @this {GenerateArtDialog}
   * @param {PointerEvent} event
   * @param {HTMLElement} target Its `data-index` says which reference.
   */
  static async #removeRef(event, target) {
    const [ref] = this.#refs.splice(Number(target.dataset.index), 1);
    URL.revokeObjectURL(ref.url);
    this.#saveInputs();
    await this.render();
  }

  /**
   * Applies the clicked image, or creates the actor or token with it in create mode.
   * @this {GenerateArtDialog}
   * @param {PointerEvent} event
   * @param {HTMLElement} target Its `data-index` says which image.
   */
  static async #pick(event, target) {
    const image = this.#images[Number(target.dataset.index)];
    if (!this.#actor) return this.#create(image);
    this.#saveInputs();
    // Read now, because the user may change scene while the upload runs.
    const targets = this.#targets();
    if (!hasTargets(targets)) return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.NoTargets'));
    await this.#applyInBackground(async () => {
      await applyArt(this.#actor, image.blob, targets, uploadImage);
      ui.notifications.info(game.i18n.format('NPCTOKEN.Applied', { name: this.#actor.name }));
    });
  }

  /**
   * Creates the actor, or only a token if that is ticked, wearing the image.
   * @param {{ blob: Blob }} image
   */
  async #create({ blob }) {
    const name = this.element.elements.actorName.value.trim();
    if (!name) return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.EmptyName'));
    if (this.element.elements.tokenOnly?.checked) return this.#createTokenOnly(name, blob);
    await this.#applyInBackground(async () => {
      const actor = await createActorWithArt({ name, type: this.#type }, blob, uploadImage);
      // The actor is complete by now, so a failed placement must not reopen the dialog to make a second one.
      if (this.#isPlacing) {
        await placeToken(actor).catch((error) => reportError(error, 'NPCTOKEN.Error.PlaceFailed'));
      }
      ui.notifications.info(game.i18n.format('NPCTOKEN.Created', { name }));
    });
  }

  /**
   * @param {string} name
   * @param {Blob} blob
   */
  async #createTokenOnly(name, blob) {
    await this.#applyInBackground(async () => {
      await placeTokenOnly(name, await uploadTokenImage(name, blob));
      ui.notifications.info(game.i18n.format('NPCTOKEN.Placed', { name }));
    });
  }

  /**
   * Puts back the actor's previous art.
   * @this {GenerateArtDialog}
   */
  static async #revert() {
    await this.#run('revert', async () => {
      await revertArt(this.#actor);
      ui.notifications.info(game.i18n.format('NPCTOKEN.Reverted', { name: this.#actor.name }));
    });
  }
}

/**
 * @param {Actor|null} actor Null to create a new actor or token.
 * @param {{ fromToken?: boolean }} [options] `fromToken` ticks the actor's placed tokens as a target.
 */
export const openGenerateDialog = (actor, options) =>
  new GenerateArtDialog(actor, options).render({ force: true });
