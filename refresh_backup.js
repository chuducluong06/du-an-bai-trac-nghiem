const fs = require('fs');
const source = 'Ôn Trắc Nghiệm.html';
const target = 'Ôn Trắc Nghiệm.backup.html';
let data = fs.readFileSync(source, 'utf8');
fs.writeFileSync(target, data, 'utf8');
console.log('Backup file refreshed with latest version.');

