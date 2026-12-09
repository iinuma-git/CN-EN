import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(projectRoot, 'src');
const distDir = path.resolve(projectRoot, 'dist');

function findFiles(dir, extension) {
  if (!fs.existsSync(dir)) return [];

  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return findFiles(entryPath, extension);
    return entry.isFile() && path.extname(entry.name) === extension ? [entryPath] : [];
  });
}

function getHtmlEntries() {
  return Object.fromEntries(
    findFiles(srcDir, '.html').map((filePath) => [
      path.relative(srcDir, filePath).replace(/\.html$/, '').split(path.sep).join('/'),
      filePath
    ])
  );
}

function getCssOutputPath(assetInfo) {
  const htmlFile = assetInfo.originalFileNames?.find((fileName) =>
    fileName.endsWith('.html')
  );
  if (!htmlFile) return 'assets/css/[name][extname]';

  const htmlPath = path.isAbsolute(htmlFile)
    ? htmlFile
    : path.resolve(srcDir, htmlFile);
  const html = fs.readFileSync(htmlPath, 'utf8');
  const stylesheetHref = [...html.matchAll(/<link\b[^>]*>/gi)]
    .map((match) => match[0])
    .filter((tag) => /\brel=["']stylesheet["']/i.test(tag))
    .map((tag) => tag.match(/\bhref=["']([^"']+)["']/i)?.[1])
    .find((href) =>
      href &&
      !/^(?:[a-z]+:|\/\/)/i.test(href) &&
      /\.(?:scss|sass|css)(?:\?.*)?$/i.test(href)
    );

  if (!stylesheetHref) {
    return 'assets/css/[name][extname]';
  }

  const cssPath = path.resolve(path.dirname(htmlPath), stylesheetHref.split('?')[0]);
  const relativePath = path.relative(srcDir, cssPath);
  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    return 'assets/css/[name][extname]';
  }

  return relativePath.replace(/\.(?:scss|sass|css)$/i, '.css').split(path.sep).join('/');
}

function copyPdfAssets() {
  const pdfSrc = path.join(srcDir, 'assets/pdf');
  const pdfDist = path.join(distDir, 'assets/pdf');

  const copyFiles = () => {
    if (!fs.existsSync(pdfSrc)) return;
    fs.mkdirSync(pdfDist, { recursive: true });
    fs.cpSync(pdfSrc, pdfDist, { recursive: true });
  };

  return {
    name: 'copy-pdf-assets',
    configureServer(server) {
      copyFiles();
      let copyTimer;
      const watcher = fs.existsSync(pdfSrc)
        ? fs.watch(pdfSrc, { recursive: true }, () => {
            clearTimeout(copyTimer);
            copyTimer = setTimeout(() => {
              copyFiles();
              server.ws.send({ type: 'full-reload' });
            }, 100);
          })
        : null;
      server.httpServer?.once('close', () => {
        clearTimeout(copyTimer);
        watcher?.close();
      });
    },
    writeBundle() {
      copyFiles();
    }
  };
}

function copyJavascriptAssets() {
  const jsSrc = path.join(srcDir, 'assets/js');
  const jsDist = path.join(distDir, 'assets/js');

  const copyFiles = () => {
    if (!fs.existsSync(jsSrc)) return;
    fs.mkdirSync(jsDist, { recursive: true });
    fs.cpSync(jsSrc, jsDist, { recursive: true });
  };

  return {
    name: 'copy-javascript-assets',
    configureServer(server) {
      copyFiles();
      let copyTimer;
      const watcher = fs.watch(jsSrc, { recursive: true }, () => {
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          copyFiles();
          server.ws.send({ type: 'full-reload' });
        }, 100);
      });
      server.httpServer?.once('close', () => {
        clearTimeout(copyTimer);
        watcher.close();
      });
    },
    writeBundle() {
      copyFiles();
    }
  };
}

function copyAllImages() {
  const imageExtensions = /\.(jpg|jpeg|png|gif|svg|webp|avif|ico)$/i;

  const copyImagesRecursively = (dir) => {
    if (!fs.existsSync(dir)) return;
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (fullPath.startsWith(distDir)) continue;

      if (entry.isDirectory()) {
        copyImagesRecursively(fullPath);
      } else if (entry.isFile() && imageExtensions.test(entry.name)) {
        const relativePath = path.relative(srcDir, fullPath);
        const destPath = path.join(distDir, relativePath);

        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.copyFileSync(fullPath, destPath);
      }
    }
  };

  return {
    name: 'copy-all-images',
    configureServer(server) {
      copyImagesRecursively(srcDir);
      let timer;
      const watcher = fs.watch(srcDir, { recursive: true }, (_eventType, fileName) => {
        if (!fileName || imageExtensions.test(fileName)) {
          clearTimeout(timer);
          timer = setTimeout(() => {
            copyImagesRecursively(srcDir);
            server.ws.send({ type: 'full-reload' });
          }, 100);
        }
      });
      server.httpServer?.once('close', () => {
        clearTimeout(timer);
        watcher.close();
      });
    },
    writeBundle() {
      copyImagesRecursively(srcDir);
    }
  };
}

function removeHtmlComments() {
  return {
    name: 'remove-html-comments',
    writeBundle() {
      for (const htmlPath of findFiles(distDir, '.html')) {
        const source = fs.readFileSync(htmlPath, 'utf8');
        const output = source.replace(
          /<!--[\s\S]*?-->/g,
          (comment) => (comment.includes('{$WP_') ? comment : '')
        );
        fs.writeFileSync(htmlPath, output);
      }
    }
  };
}

export default defineConfig({
  root: srcDir,
  base: './',
  publicDir: path.resolve(projectRoot, 'static'),

  plugins: [
    copyPdfAssets(),
    copyJavascriptAssets(),
    copyAllImages(),
    removeHtmlComments()
  ],

  build: {
    outDir: distDir,
    emptyOutDir: true,
    assetsInlineLimit: 0,
    minify: false,
    cssMinify: true,

    rollupOptions: {
      input: getHtmlEntries(),
      output: {
        entryFileNames: 'assets/js/[name].js',
        chunkFileNames: 'assets/js/[name].js',
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith('.css')) {
            return getCssOutputPath(assetInfo);
          }

          const originalFileName = assetInfo.originalFileNames?.[0];
          if (!originalFileName) {
            return 'assets/[name][extname]';
          }

          const sourcePath = path.isAbsolute(originalFileName)
            ? originalFileName
            : path.resolve(srcDir, originalFileName);

          const relativePath = path.relative(srcDir, sourcePath);

          if (
            relativePath.startsWith('..') ||
            path.isAbsolute(relativePath)
          ) {
            return 'assets/[name][extname]';
          }

          return relativePath.split(path.sep).join('/');
        }
      }
    }
  }
});
