const fs = require('fs');
const path = require('path');

const srcDir = path.join(__dirname, 'artifacts/contracts');
const destDir = path.join(__dirname, '../arc-payroll-frontend/src/contracts');

if (!fs.existsSync(destDir)) {
  fs.mkdirSync(destDir, { recursive: true });
}

function copyContract(contractName) {
  const artifactPath = path.join(srcDir, `${contractName}.sol/${contractName}.json`);
  if (!fs.existsSync(artifactPath)) return;
  const artifact = require(artifactPath);
  
  const content = `export const ${contractName}ABI = ${JSON.stringify(artifact.abi, null, 2)} as const;
export const ${contractName}Bytecode = "${artifact.bytecode}";
`;
  
  fs.writeFileSync(path.join(destDir, `${contractName}.ts`), content);
  console.log(`Copied ${contractName} to frontend.`);
}

copyContract('InvoiceRegistry');
copyContract('PayrollEscrow');
