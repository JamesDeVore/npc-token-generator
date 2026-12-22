import { applyArt, previousArt, revertArt, sceneTokens } from './art.js';
import { MODULE_ID } from './constants.js';
import { getActiveProvider } from './providers/index.js';

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

class GenerateArtDialog extends HandlebarsApplicationMixin(ApplicationV2) {
  static DEFAULT_OPTIONS = {
    tag: 'form',
    classes: [MODULE_ID],
    window: { icon: 'fa-solid fa-wand-magic-sparkles' },
    position: { width: 480 },
    form: { handler: GenerateArtDialog.#generate, closeOnSubmit: false },
    actions: { pick: GenerateArtDialog.#pick, revert: GenerateArtDialog.#revert },
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/generate.hbs` } };

  #actor;
  #prompt = '';
  #applyTo;
  #images = [];
  #isBusy = false;

  constructor(actor, { fromToken = false } = {}) {
    super({ id: `${MODULE_ID}-${actor.id}` });
    this.#actor = actor;
    this.#applyTo = { portrait: true, prototype: true, placed: fromToken };
  }

  get title() {
    return game.i18n.format('NPCTOKEN.Dialog.Title', { name: this.#actor.name });
  }

  async _prepareContext() {
    const images = this.#images.map(({ url }, index) => ({
      url,
      label: game.i18n.format('NPCTOKEN.Dialog.Option', { number: index + 1 }),
    }));
    return {
      id: this.id,
      prompt: this.#prompt,
      images,
      isBusy: this.#isBusy,
      applyTo: this.#applyTo,
      hasPlacedTokens: sceneTokens(canvas.scene, this.#actor).length > 0,
      canRevert: Boolean(previousArt(this.#actor)),
    };
  }

  // Rendering replaces the form, so keep what the user typed and ticked.
  #saveInputs() {
    const { prompt, portrait, prototype, placed } = this.element.elements;
    this.#prompt = prompt.value;
    this.#applyTo = { portrait: portrait.checked, prototype: prototype.checked, placed: Boolean(placed?.checked) };
  }

  #targets() {
    const { portrait, prototype, placed } = this.#applyTo;
    const scene = canvas.scene;
    return { portrait, prototype, scene, tokens: placed ? sceneTokens(scene, this.#actor) : [] };
  }

  _onClose(options) {
    super._onClose(options);
    this.#discardImages();
  }

  #discardImages() {
    for (const { url } of this.#images) URL.revokeObjectURL(url);
    this.#images = [];
  }

  // Runs one job at a time, showing the busy state and reporting failures.
  async #run(job) {
    if (this.#isBusy) return;
    this.#saveInputs();
    this.#isBusy = true;
    await this.render();
    try {
      await job();
    } catch (error) {
      console.error(`${MODULE_ID} |`, error);
      ui.notifications.error(game.i18n.format('NPCTOKEN.Error.Failed', { message: error.message }));
    } finally {
      this.#isBusy = false;
      await this.render();
    }
  }

  static async #generate(event, form, formData) {
    const prompt = formData.object.prompt.trim();
    if (!prompt) return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.EmptyPrompt'));
    await this.#run(async () => {
      const blobs = await getActiveProvider().generate({ prompt, refs: [], n: 4, size: 1024, transparent: false });
      this.#discardImages();
      this.#images = blobs.map((blob) => ({ blob, url: URL.createObjectURL(blob) }));
    });
  }

  static async #pick(event, target) {
    const image = this.#images[Number(target.dataset.index)];
    await this.#run(async () => {
      const isApplied = await applyArt(this.#actor, image.blob, this.#targets());
      if (!isApplied) return ui.notifications.warn(game.i18n.localize('NPCTOKEN.Error.NoTargets'));
      ui.notifications.info(game.i18n.format('NPCTOKEN.Applied', { name: this.#actor.name }));
      await this.close();
    });
  }

  static async #revert() {
    await this.#run(async () => {
      await revertArt(this.#actor);
      ui.notifications.info(game.i18n.format('NPCTOKEN.Reverted', { name: this.#actor.name }));
    });
  }
}

export const openGenerateDialog = (actor, options) =>
  new GenerateArtDialog(actor, options).render({ force: true });
