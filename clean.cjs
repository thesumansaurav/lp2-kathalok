const fs = require('fs');
let html = fs.readFileSync('design/lp11.html', 'utf8');
html = html.replace(/src=\"data:image[^\"]+\"/g, 'src=\"/logo.png\"');
html = html.replace(/url\([^)]+\)/g, 'url(\'/bg-lp11.jpg\')');
const body = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)[1];
fs.writeFileSync('body_clean.html', body);
