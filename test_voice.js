const fs = require('fs');

console.log('Testing Vietnamese voice detection logic...');

const mockVoices = [
    { name: 'Microsoft David Desktop - English (United States)', lang: 'en-US' },
    { name: 'Microsoft Zira Desktop - English (United States)', lang: 'en-US' },
    { name: 'Microsoft HoaiMy Online (Natural) - Vietnamese (Vietnam)', lang: 'vi-VN' },
    { name: 'Microsoft NamMinh Online (Natural) - Vietnamese (Vietnam)', lang: 'vi-VN' }
];

function findViVoice(voices) {
    let vi = voices.find(v => v.lang === 'vi-VN' || v.lang === 'vi_VN');
    if (!vi) vi = voices.find(v => v.lang.toLowerCase().startsWith('vi'));
    if (!vi) vi = voices.find(v => /vietnam|vietnamese|hoaimy|namminh|an\b/i.test(v.name));
    return vi;
}

const found = findViVoice(mockVoices);
console.log('Detected Voice:', found ? found.name : 'NONE');
if (found && found.name.includes('HoaiMy')) {
    console.log('Vietnamese Voice Test: PASSED!');
} else {
    console.error('Vietnamese Voice Test: FAILED!');
    process.exit(1);
}
