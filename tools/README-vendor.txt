As bibliotecas (Three.js 0.187 + cannon-es 0.20) ja estao empacotadas em lib/vendor.min.js.
Para refaze-las:  npm i three cannon-es esbuild && npx esbuild tools/vendor-entry.js --bundle --minify --format=iife --outfile=lib/vendor.min.js
Licencas: Three.js (MIT), cannon-es (MIT).
