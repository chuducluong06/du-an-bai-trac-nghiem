/**
 * Script kiểm thử Gemini thinkingBudget qua Backend Proxy hoặc GEMINI_API_KEY trong biến môi trường.
 * Không lưu API key trong mã nguồn.
 */
const apiKey = (process.env.GEMINI_API_KEY || '').trim();
const proxyUrl = (process.env.PROXY_URL || '').trim();
const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

async function testWithThinkingConfig(budget) {
  const t0 = Date.now();
  try {
    let res;
    if (proxyUrl) {
      res = await fetch(proxyUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: '1+1=?',
          model,
          generationConfig: {
            thinkingConfig: { thinkingBudget: budget }
          }
        })
      });
    } else {
      if (!apiKey) {
        console.error('Missing GEMINI_API_KEY or PROXY_URL environment variable.');
        process.exitCode = 1;
        return;
      }
      res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: '1+1=?' }] }],
            generationConfig: {
              thinkingConfig: { thinkingBudget: budget }
            }
          })
        }
      );
    }

    const data = await res.json();
    console.log(`budget=${budget} Status: ${res.status} Time: ${Date.now() - t0}ms`);
    if (res.status === 200) {
      const answerText = data.text || data.candidates?.[0]?.content?.parts?.[0]?.text || '';
      console.log('Ans:', answerText.trim());
    } else {
      console.log('Err:', data.error?.message || JSON.stringify(data));
    }
  } catch (e) {
    console.log('Catch:', e.message);
  }
}

async function run() {
  await testWithThinkingConfig(0);
}

run();
