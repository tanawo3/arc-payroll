const fs = require('fs');
const filePath = './src/app/page.tsx';
let content = fs.readFileSync(filePath, 'utf8');

// The file contains literal backslashes from the previous tool call error:
// \`0x\${string}\`
content = content.replace(/\\`0x\\\$\\{string\\}\\`/g, '`0x${string}`');

fs.writeFileSync(filePath, content);
console.log('Fixed TypeScript template literals!');
