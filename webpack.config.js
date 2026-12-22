import path from 'node:path';
import CopyPlugin from 'copy-webpack-plugin';

export default (env, argv) => ({
  entry: './src/index.js',
  output: {
    path: path.resolve(import.meta.dirname, 'dist'),
    filename: 'scripts/index.js',
    module: true,
    clean: true,
  },
  experiments: { outputModule: true },
  devtool: argv.mode === 'development' ? 'source-map' : false,
  plugins: [new CopyPlugin({ patterns: [{ from: 'static' }, { from: 'LICENSE' }] })],
});
