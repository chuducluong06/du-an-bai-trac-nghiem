const fs = require('fs');
const path = require('path');

const targetPath = path.join(__dirname, 'Ôn Trắc Nghiệm.html');
let content = fs.readFileSync(targetPath, 'utf8');

// 1. ADD CSS STYLES FOR IMPROVED QUESTION TYPES
const cssAdditions = `
        /* Enhanced Interactive States for Multi, TF, and Drag */
        .multi-item.selected {
            background: rgba(99, 102, 241, 0.15) !important;
            border-color: var(--accent-cyan) !important;
            box-shadow: 0 0 12px rgba(6, 182, 212, 0.25);
        }
        .multi-item.missed {
            border: 2px dashed var(--accent-emerald) !important;
            background: rgba(16, 185, 129, 0.08) !important;
        }

        .tf-item {
            transition: all 0.2s ease;
        }
        .tf-item.tf-correct-row {
            border-left: 5px solid var(--accent-emerald) !important;
            background: rgba(16, 185, 129, 0.08) !important;
        }
        .tf-item.tf-wrong-row {
            border-left: 5px solid var(--accent-rose) !important;
            background: rgba(244, 63, 94, 0.08) !important;
        }
        .tf-btn.selected-val {
            background: linear-gradient(135deg, var(--accent-indigo), var(--accent-cyan)) !important;
            border-color: var(--accent-cyan) !important;
            color: #ffffff !important;
            box-shadow: 0 0 12px rgba(6, 182, 212, 0.4);
        }
        .tf-btn.btn-key-true {
            outline: 2px solid var(--accent-emerald) !important;
            outline-offset: 2px;
        }
        .tf-btn.btn-key-false {
            outline: 2px solid var(--accent-rose) !important;
            outline-offset: 2px;
        }

        .drag-item.placed-in-zone {
            opacity: 0.3 !important;
            pointer-events: none !important;
            text-decoration: line-through !important;
            border-style: dashed !important;
        }
        .drop-zone.zone-correct {
            border-color: var(--accent-emerald) !important;
            background: rgba(16, 185, 129, 0.08) !important;
        }
        .drop-zone.zone-wrong {
            border-color: var(--accent-rose) !important;
            background: rgba(244, 63, 94, 0.08) !important;
        }
`;

// Insert CSS before </style>
content = content.replace('    </style>', cssAdditions + '\n    </style>');

// 2. REPLACE renderMulti, renderTF, renderDrag, speakCurrentQuestion, submitQuiz, showDetail
const newFunctions = `
// ==========================================
// 🧩 ENHANCED LOGICAL QUESTION RENDERERS
// ==========================================

function renderQ(idx) {
    let qs = getQ();
    if (qs.length === 0) return;
    curQ = idx;
    closeAIPanel();
    updateNumbers();
    let q = qs[idx];
    let c = document.getElementById('questionContent');

    if (q.type === 'single') renderSingle(q, c);
    else if (q.type === 'multi') renderMulti(q, c);
    else if (q.type === 'drag') renderDrag(q, c);
    else if (q.type === 'truefalse') renderTF(q, c);
    else if (q.type === 'fill') renderFill(q, c);

    updateButtons();
}

// 1. SINGLE CHOICE
function renderSingle(q, c) {
    let saved = answers[curQ] ? answers[curQ][0] : null;
    let locked = submitted || (saved !== null);
    let html = \`<div class="question-text">\${q.text}</div>\`;

    q.opts.forEach((opt, i) => {
        let cls = '';
        if (submitted || saved !== null) {
            if (i === q.correct) cls = 'correct';
            if (saved === i && i !== q.correct) cls = 'wrong';
        }
        html += \`<div class="option-item \${cls}" data-i="\${i}">\${opt}</div>\`;
    });

    if (saved !== null && saved !== q.correct) {
        let correctLetter = String.fromCharCode(65 + q.correct);
        html += \`<div class="correct-answer-hint">✅ <strong>Đáp án đúng:</strong> \${correctLetter}. \${q.opts[q.correct]}</div>\`;
    }
    c.innerHTML = html;

    if (!locked) {
        c.querySelectorAll('.option-item').forEach(el => {
            el.onclick = () => {
                let val = parseInt(el.dataset.i);
                answers[curQ] = [val];
                results[curQ] = (val === q.correct);
                updateNumbers();
                renderQ(curQ);
            };
        });
    }
}

// 2. ENHANCED MULTIPLE CHOICE (Chọn 2 hoặc nhiều đáp án)
function renderMulti(q, c) {
    let saved = answers[curQ] || [];
    let isEvaluated = (results[curQ] !== undefined);
    let locked = submitted || isEvaluated;
    let req = q.required || (Array.isArray(q.correct) ? q.correct.length : 2);

    let html = \`<div class="question-text">\${q.text}</div>\`;
    html += \`
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; background:rgba(99,102,241,0.08); padding:8px 14px; border-radius:var(--radius-md); border:1px solid var(--border-glow);">
            <span style="font-size:0.85rem; color:var(--accent-cyan); font-weight:600;">
                ✓ Vui lòng chọn đúng \${req} đáp án
            </span>
            <span class="badge-pill" id="multiSelectedBadge" style="background:rgba(6,182,212,0.15); color:var(--accent-cyan);">
                Đã chọn: \${saved.length}/\${req}
            </span>
        </div>
        <div id="multiList">
    \`;

    for (let i = 0; i < q.opts.length; i++) {
        let opt = q.opts[i];
        let isSelected = saved.includes(i);
        let cls = '';
        let badge = '';

        if (locked) {
            let isTarget = q.correct.includes(i);
            if (isTarget && isSelected) {
                cls = 'correct';
                badge = '<span style="color:var(--accent-emerald); font-weight:700; margin-left:auto;">✅ Đúng</span>';
            } else if (!isTarget && isSelected) {
                cls = 'wrong';
                badge = '<span style="color:var(--accent-rose); font-weight:700; margin-left:auto;">❌ Sai</span>';
            } else if (isTarget && !isSelected) {
                cls = 'missed';
                badge = '<span style="color:var(--accent-emerald); font-size:0.8rem; margin-left:auto;">(Đáp án đúng bị sót)</span>';
            }
        } else if (isSelected) {
            cls = 'selected';
        }

        html += \`
            <div class="multi-item \${cls}" data-i="\${i}" style="cursor:\${locked ? 'default' : 'pointer'};">
                <input type="checkbox" value="\${i}" \${isSelected ? 'checked' : ''} \${locked ? 'disabled' : ''} style="pointer-events:none;">
                <span style="flex:1;">\${opt}</span>
                \${badge}
            </div>
        \`;
    }
    html += \`</div>\`;

    if (!locked) {
        html += \`
            <div style="display:flex; gap:10px; margin-top:16px;">
                <button class="btn btn-ai-primary" id="confirmMultiBtn" style="\${saved.length === req ? '' : 'opacity:0.6;'}">
                    ✅ Xác nhận đáp án (\${saved.length}/\${req})
                </button>
                <button class="btn btn-glass" onclick="resetCurrentMulti()" style="padding:8px 14px;">Xóa chọn</button>
            </div>
        \`;
    } else {
        let isCorrect = results[curQ];
        let correctLetters = q.correct.map(i => String.fromCharCode(65 + i)).join(', ');
        html += \`
            <div class="correct-answer-hint" style="\${isCorrect ? 'background:rgba(16,185,129,0.15); border-color:var(--accent-emerald);' : ''}">
                \${isCorrect ? '🎉 <strong>Xuất sắc!</strong> Bạn đã chọn hoàn toàn chính xác.' : \`❌ <strong>Chưa chính xác!</strong> Đáp án đúng là: <strong>\${correctLetters}</strong>\`}
            </div>
            <div style="margin-top:12px;">
                <button class="btn btn-glass" onclick="resetCurrentMulti()" style="font-size:0.8rem; padding:6px 14px;">🔄 Làm lại câu này</button>
            </div>
        \`;
    }

    c.innerHTML = html;

    if (!locked) {
        c.querySelectorAll('.multi-item').forEach(el => {
            el.onclick = () => {
                let val = parseInt(el.dataset.i);
                let currentSaved = answers[curQ] || [];
                if (currentSaved.includes(val)) {
                    currentSaved = currentSaved.filter(x => x !== val);
                } else {
                    if (currentSaved.length >= req) {
                        showToast(\`⚠️ Bạn chỉ được chọn tối đa \${req} đáp án! Hãy bỏ bớt 1 đáp án trước.\`, 'warning');
                        return;
                    }
                    currentSaved.push(val);
                }
                answers[curQ] = currentSaved;
                updateNumbers();
                renderMulti(q, c);
            };
        });

        let confirmBtn = document.getElementById('confirmMultiBtn');
        if (confirmBtn) {
            confirmBtn.onclick = () => {
                let currentSaved = answers[curQ] || [];
                if (currentSaved.length !== req) {
                    showToast(\`⚠️ Vui lòng chọn đủ \${req} đáp án trước khi xác nhận!\`, 'error');
                    return;
                }
                let isCorrect = JSON.stringify(currentSaved.slice().sort()) === JSON.stringify(q.correct.slice().sort());
                results[curQ] = isCorrect;
                updateNumbers();
                renderQ(curQ);
                showToast(isCorrect ? '🎉 Bạn đã chọn chính xác!' : '❌ Chưa chính xác, hãy xem đáp án đối chiếu!', isCorrect ? 'success' : 'error');
            };
        }
    }
}

function resetCurrentMulti() {
    delete answers[curQ];
    delete results[curQ];
    updateNumbers();
    renderQ(curQ);
}

// 3. ENHANCED TRUE / FALSE (Chọn xong tất cả mệnh đề rồi mới xác nhận)
function renderTF(q, c) {
    let saved = answers[curQ] || {};
    let isEvaluated = (results[curQ] !== undefined);
    let locked = submitted || isEvaluated;
    let answeredCount = Object.keys(saved).length;
    let totalItems = q.items.length;

    let html = \`<div class="question-text">\${q.text}</div>\`;
    html += \`
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; background:rgba(99,102,241,0.08); padding:8px 14px; border-radius:var(--radius-md); border:1px solid var(--border-glow);">
            <span style="font-size:0.85rem; color:var(--accent-cyan); font-weight:600;">
                ✓ Chọn Đúng hoặc Sai cho tất cả \${totalItems} mệnh đề
            </span>
            <span class="badge-pill" style="background:rgba(6,182,212,0.15); color:var(--accent-cyan);">
                Đã chọn: \${answeredCount}/\${totalItems}
            </span>
        </div>
    \`;

    for (let idx = 0; idx < q.items.length; idx++) {
        let item = q.items[idx];
        let val = saved[idx];
        let rowCls = '';
        let statusBadge = '';

        let btnTrueClass = (val === true) ? 'selected-val' : '';
        let btnFalseClass = (val === false) ? 'selected-val' : '';

        if (locked) {
            let isItemCorrect = (val === item.correct);
            if (isItemCorrect) {
                rowCls = 'tf-correct-row';
                statusBadge = '<span style="color:var(--accent-emerald); font-weight:700; font-size:0.85rem;">✅ Đúng</span>';
            } else {
                rowCls = 'tf-wrong-row';
                let correctStr = item.correct ? 'ĐÚNG' : 'SAI';
                statusBadge = \`<span style="color:var(--accent-rose); font-weight:700; font-size:0.85rem;">❌ Sai (Đáp án: \${correctStr})</span>\`;
            }
        }

        html += \`
            <div class="tf-item \${rowCls}" data-idx="\${idx}">
                <div class="tf-row">
                    <div class="tf-text">
                        <strong>\${idx + 1}.</strong> \${item.text}
                    </div>
                    <div style="display:flex; align-items:center; gap:10px;">
                        <div class="tf-buttons">
                            <button class="tf-btn \${btnTrueClass} \${locked && item.correct === true ? 'btn-key-true' : ''}" data-val="true" \${locked ? 'disabled' : ''}>
                                Đúng
                            </button>
                            <button class="tf-btn \${btnFalseClass} \${locked && item.correct === false ? 'btn-key-false' : ''}" data-val="false" \${locked ? 'disabled' : ''}>
                                Sai
                            </button>
                        </div>
                        \${statusBadge}
                    </div>
                </div>
            </div>
        \`;
    }

    if (!locked) {
        html += \`
            <div style="display:flex; gap:10px; margin-top:16px;">
                <button class="btn btn-ai-primary" id="confirmTFBtn" style="\${answeredCount === totalItems ? '' : 'opacity:0.6;'}">
                    ✅ Xác nhận đáp án (\${answeredCount}/\${totalItems})
                </button>
                <button class="btn btn-glass" onclick="resetCurrentTF()" style="padding:8px 14px;">Làm lại câu này</button>
            </div>
        \`;
    } else {
        let isAllCorrect = results[curQ];
        html += \`
            <div class="correct-answer-hint" style="\${isAllCorrect ? 'background:rgba(16,185,129,0.15); border-color:var(--accent-emerald);' : ''}">
                \${isAllCorrect ? '🎉 <strong>Tuyệt vời!</strong> Bạn đã trả lời chính xác tất cả các mệnh đề Đúng/Sai.' : '⚠️ <strong>Chưa hoàn toàn chính xác!</strong> Hãy xem các mệnh đề được chỉ rõ đáp án đúng ở trên.'}
            </div>
            <div style="margin-top:12px;">
                <button class="btn btn-glass" onclick="resetCurrentTF()" style="font-size:0.8rem; padding:6px 14px;">🔄 Làm lại câu này</button>
            </div>
        \`;
    }

    c.innerHTML = html;

    if (!locked) {
        c.querySelectorAll('.tf-buttons button').forEach(btn => {
            btn.onclick = function(e) {
                e.stopPropagation();
                let parent = this.closest('.tf-item');
                let idx = parseInt(parent.dataset.idx);
                let value = (this.dataset.val === 'true');

                let currentAnswers = { ...(answers[curQ] || {}), [idx]: value };
                answers[curQ] = currentAnswers;
                updateNumbers();
                renderTF(q, c);
            };
        });

        let confirmBtn = document.getElementById('confirmTFBtn');
        if (confirmBtn) {
            confirmBtn.onclick = () => {
                let currentAnswers = answers[curQ] || {};
                if (Object.keys(currentAnswers).length !== totalItems) {
                    showToast(\`⚠️ Vui lòng trả lời đủ cả \${totalItems} mệnh đề trước khi xác nhận!\`, 'error');
                    return;
                }
                let allCorrect = true;
                for (let i = 0; i < totalItems; i++) {
                    if (currentAnswers[i] !== q.items[i].correct) allCorrect = false;
                }
                results[curQ] = allCorrect;
                updateNumbers();
                renderQ(curQ);
                showToast(allCorrect ? '🎉 Tất cả mệnh đề đều chính xác!' : '❌ Có mệnh đề chưa đúng, hãy xem lại kết quả!', allCorrect ? 'success' : 'error');
            };
        }
    }
}

function resetCurrentTF() {
    delete answers[curQ];
    delete results[curQ];
    updateNumbers();
    renderQ(curQ);
}

// 4. ENHANCED DRAG & DROP (Theo dõi theo vị trí chỉ mục - Index Tracking, không bị lỗi từ trùng lặp)
let activeSelectedDragIdx = null;

function renderDrag(q, c) {
    let saved = answers[curQ] || {};
    let isEvaluated = (results[curQ] !== undefined);
    let locked = submitted || isEvaluated;

    let placedIndices = [];
    for (let k in saved) {
        if (Array.isArray(saved[k])) placedIndices.push(...saved[k]);
    }

    let html = \`<div class="question-text">\${q.text}</div>\`;
    html += \`
        <div style="font-size:0.85rem; color:var(--accent-cyan); margin-bottom:12px; font-weight:600; display:flex; justify-content:space-between; align-items:center;">
            <span>✓ Kéo thả hoặc Chạm vào từ rồi chạm vào ô tương ứng để ghép</span>
            <span class="badge-pill">Đã ghép: \${placedIndices.length}/\${q.draggables.length}</span>
        </div>
    \`;

    // Draggable Pool
    html += \`<div class="drag-pool" id="dragPool">\`;
    q.draggables.forEach((itemText, dIdx) => {
        let isPlaced = placedIndices.includes(dIdx);
        html += \`
            <div class="drag-item \${isPlaced ? 'placed-in-zone' : ''}" 
                 draggable="\${!isPlaced && !locked}" 
                 data-idx="\${dIdx}" 
                 data-text="\${itemText}"
                 style="\${isPlaced ? 'opacity:0.3; pointer-events:none; text-decoration:line-through;' : ''}">
                \${itemText}
            </div>
        \`;
    });
    html += \`</div>\`;

    // Drop Zones
    html += \`<div class="drop-zones">\`;
    q.items.forEach((itemTitle, zIdx) => {
        let zoneItemIndices = saved[zIdx] || [];
        let zoneCls = '';
        let zoneBadge = '';

        if (locked) {
            let userTexts = zoneItemIndices.map(idx => q.draggables[idx]).sort();
            let targetTexts = (q.matches[zIdx] || []).slice().sort();
            let isZoneOk = JSON.stringify(userTexts) === JSON.stringify(targetTexts);

            if (isZoneOk) {
                zoneCls = 'zone-correct';
                zoneBadge = '<span style="color:var(--accent-emerald); font-weight:700;">✅ Đúng</span>';
            } else {
                zoneCls = 'zone-wrong';
                zoneBadge = \`<div style="color:var(--accent-emerald); font-size:0.8rem; margin-top:6px;">🎯 Đáp án chuẩn: <strong>\${targetTexts.join(', ')}</strong></div>\`;
            }
        }

        html += \`
            <div class="drop-zone \${zoneCls}" data-zone="\${zIdx}">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                    <div class="drop-zone-title" style="margin-bottom:0;">\${itemTitle}</div>
                    \${locked && typeof zoneBadge === 'string' && zoneBadge.startsWith('<span') ? zoneBadge : ''}
                </div>
                <div class="drop-target" data-zone="\${zIdx}">
                    \${zoneItemIndices.length === 0 ? '<span style="font-size:0.8rem; color:var(--text-muted); font-style:italic;">Thả hoặc chạm từ vào đây...</span>' : ''}
                    \${zoneItemIndices.map(dIdx => \`
                        <div class="drag-item placed" data-idx="\${dIdx}" data-zone="\${zIdx}" style="cursor:\${locked ? 'default' : 'pointer'};">
                            \${q.draggables[dIdx]} \${locked ? '' : '<span style="margin-left:4px; font-weight:bold;">✕</span>'}
                        </div>
                    \`).join('')}
                </div>
                \${locked && typeof zoneBadge === 'string' && zoneBadge.startsWith('<div') ? zoneBadge : ''}
            </div>
        \`;
    });
    html += \`</div>\`;

    if (!locked) {
        html += \`
            <div style="display:flex; gap:10px; margin-top:16px;">
                <button class="btn btn-ai-primary" id="checkDragBtn">
                    ✅ Kiểm tra kết quả ghép (\${placedIndices.length}/\${q.draggables.length})
                </button>
                <button class="btn btn-glass" onclick="resetCurrentDrag()" style="padding:8px 14px;">Làm lại câu này</button>
            </div>
        \`;
    } else {
        let isAllOk = results[curQ];
        html += \`
            <div class="correct-answer-hint" style="\${isAllOk ? 'background:rgba(16,185,129,0.15); border-color:var(--accent-emerald);' : ''}">
                \${isAllOk ? '🎉 <strong>Chính xác 100%!</strong> Bạn đã ghép cặp hoàn hảo.' : '⚠️ <strong>Chưa chính xác!</strong> Hãy xem lại các cặp ghép chuẩn hiển thị ở từng ô.'}
            </div>
            <div style="margin-top:12px;">
                <button class="btn btn-glass" onclick="resetCurrentDrag()" style="font-size:0.8rem; padding:6px 14px;">🔄 Làm lại câu này</button>
            </div>
        \`;
    }

    c.innerHTML = html;

    if (!locked) {
        c.querySelectorAll('#dragPool .drag-item:not(.placed-in-zone)').forEach(el => {
            el.ondragstart = (e) => {
                e.dataTransfer.setData('text/plain', el.dataset.idx);
            };
            el.onclick = (e) => {
                e.stopPropagation();
                c.querySelectorAll('.drag-item').forEach(d => d.style.boxShadow = '');
                activeSelectedDragIdx = parseInt(el.dataset.idx);
                el.style.boxShadow = '0 0 14px var(--accent-cyan)';
                showToast(\`👉 Đang chọn "\${el.dataset.text}". Hãy chạm vào ô bạn muốn đặt!\`, 'info');
            };
        });

        c.querySelectorAll('.drop-target .drag-item.placed').forEach(el => {
            el.onclick = (e) => {
                e.stopPropagation();
                let zIdx = parseInt(el.dataset.zone);
                let dIdx = parseInt(el.dataset.idx);
                if (answers[curQ] && answers[curQ][zIdx]) {
                    answers[curQ][zIdx] = answers[curQ][zIdx].filter(x => x !== dIdx);
                    updateNumbers();
                    renderDrag(q, c);
                }
            };
        });

        c.querySelectorAll('.drop-zone').forEach(zone => {
            let zIdx = parseInt(zone.dataset.zone);
            zone.ondragover = (e) => { e.preventDefault(); zone.classList.add('dragover'); };
            zone.ondragleave = () => zone.classList.remove('dragover');
            zone.ondrop = (e) => {
                e.preventDefault();
                zone.classList.remove('dragover');
                let dIdx = parseInt(e.dataTransfer.getData('text/plain'));
                if (!isNaN(dIdx)) placeDragIndex(dIdx, zIdx);
            };
            zone.onclick = () => {
                if (activeSelectedDragIdx !== null && activeSelectedDragIdx !== undefined) {
                    placeDragIndex(activeSelectedDragIdx, zIdx);
                    activeSelectedDragIdx = null;
                }
            };
        });

        let checkBtn = document.getElementById('checkDragBtn');
        if (checkBtn) {
            checkBtn.onclick = () => {
                let allOk = true;
                let userAnswers = answers[curQ] || {};
                q.items.forEach((itemTitle, zIdx) => {
                    let userIndices = userAnswers[zIdx] || [];
                    let userTexts = userIndices.map(idx => q.draggables[idx]).sort();
                    let targetTexts = (q.matches[zIdx] || []).slice().sort();
                    if (JSON.stringify(userTexts) !== JSON.stringify(targetTexts)) {
                        allOk = false;
                    }
                });
                results[curQ] = allOk;
                updateNumbers();
                renderQ(curQ);
                showToast(allOk ? '🎉 Ghép cặp hoàn toàn chính xác!' : '❌ Có vị trí ghép chưa đúng, hãy xem lại!', allOk ? 'success' : 'error');
            };
        }
    }
}

function placeDragIndex(dIdx, zIdx) {
    if (dIdx === null || dIdx === undefined || isNaN(dIdx)) return;
    if (!answers[curQ]) answers[curQ] = {};
    for (let k in answers[curQ]) {
        if (Array.isArray(answers[curQ][k])) {
            answers[curQ][k] = answers[curQ][k].filter(x => x !== dIdx);
        }
    }
    if (!answers[curQ][zIdx]) answers[curQ][zIdx] = [];
    answers[curQ][zIdx].push(dIdx);
    updateNumbers();
    renderDrag(getQ()[curQ], document.getElementById('questionContent'));
}

function resetCurrentDrag() {
    delete answers[curQ];
    delete results[curQ];
    activeSelectedDragIdx = null;
    updateNumbers();
    renderQ(curQ);
}
`;

// Replace renderQ to renderFill in content
const renderRegex = /function renderQ\(idx\) \{[\s\S]*?function renderFill\(q, c\) \{[\s\S]*?\n\}/;
const oldRenderMatch = content.match(renderRegex);
if (oldRenderMatch) {
    // Preserve renderFill at the end of newFunctions
    const renderFillMatch = content.match(/function renderFill\(q, c\) \{[\s\S]*?\n\}/);
    content = content.replace(oldRenderMatch[0], newFunctions + '\n\n' + renderFillMatch[0]);
    console.log('Replaced question renderers successfully.');
} else {
    console.error('Could not match old renderers!');
}

// 3. IMPROVED VIETNAMESE TTS
const newVoiceLogic = `
// ==========================================
// 🔊 DEDICATED VIETNAMESE VOICE ENGINE (TTS)
// ==========================================

let vietnameseVoice = null;

function loadVietnameseVoice() {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    // 1. Direct match vi-VN or vi_VN
    vietnameseVoice = voices.find(v => v.lang === 'vi-VN' || v.lang === 'vi_VN');
    // 2. Starts with vi
    if (!vietnameseVoice) {
        vietnameseVoice = voices.find(v => v.lang.toLowerCase().startsWith('vi'));
    }
    // 3. Name contains Vietnamese or Vietnam or HoaiMy, NamMinh, An, etc.
    if (!vietnameseVoice) {
        vietnameseVoice = voices.find(v => /vietnam|vietnamese|hoaimy|namminh|an\\b/i.test(v.name));
    }
    return vietnameseVoice;
}

if ('speechSynthesis' in window) {
    window.speechSynthesis.onvoiceschanged = () => {
        loadVietnameseVoice();
    };
    loadVietnameseVoice();
}

function speakCurrentQuestion() {
    if (!('speechSynthesis' in window)) {
        showToast('Trình duyệt không hỗ trợ đọc giọng nói', 'warning');
        return;
    }
    
    // Toggle stop if already speaking
    if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        showToast('⏹️ Đã dừng giọng đọc', 'info');
        return;
    }

    let qs = getQ();
    if (qs.length === 0) return;
    let q = qs[curQ];

    // Clean text for natural speech
    let cleanText = q.text.replace(/^[Cc]âu\\s*(\\d+)[:.]/, 'Câu $1: ')
                          .replace(/[*_\\[\\]]/g, ' ')
                          .replace(/\\s+/g, ' ');

    let speechText = cleanText + '. ';

    if (q.type === 'single' || q.type === 'multi') {
        if (q.opts) {
            q.opts.forEach(opt => {
                let cleanOpt = opt.replace(/[*_\\[\\]]/g, ' ')
                                  .replace(/^([A-D])[:.)\\-]\\s*/i, 'Phương án $1: ');
                speechText += cleanOpt + '. ';
            });
        }
    } else if (q.type === 'truefalse') {
        if (q.items) {
            q.items.forEach((it, i) => {
                speechText += \`Mệnh đề \${i + 1}: \${it.text}. \`;
            });
        }
    } else if (q.type === 'drag') {
        if (q.items) {
            speechText += 'Các nhóm cần ghép gồm: ' + q.items.join(', ') + '. ';
        }
    }

    let utter = new SpeechSynthesisUtterance(speechText);
    let viVoice = loadVietnameseVoice();
    if (viVoice) {
        utter.voice = viVoice;
        utter.lang = viVoice.lang || 'vi-VN';
    } else {
        utter.lang = 'vi-VN';
    }
    
    utter.rate = 0.95; // Tốc độ tự nhiên, rõ chữ
    utter.pitch = 1.0;

    utter.onstart = () => showToast(\`🔊 Đang đọc Tiếng Việt (\${viVoice ? viVoice.name.split(' - ')[0] : 'Chuẩn'}). Bấm lại để dừng.\`, 'info');
    utter.onerror = () => showToast('⚠️ Không thể phát âm thanh', 'warning');

    window.speechSynthesis.speak(utter);
}
`;

const oldSpeakRegex = /function speakCurrentQuestion\(\) \{[\s\S]*?showToast\('🔊 Đang đọc to câu hỏi\.\.\.', 'info'\);\s*\}/;
content = content.replace(oldSpeakRegex, newVoiceLogic);
console.log('Replaced TTS logic with dedicated Vietnamese Voice engine.');

// 4. UPDATE submitQuiz and showDetail TO MATCH NEW DATA FORMATS
const newSubmitLogic = `
function submitQuiz() {
    if (timerId) clearInterval(timerId);
    submitted = true;
    totalScore = 0;
    let qs = getQ();

    qs.forEach((q, idx) => {
        let ans = answers[idx];
        let correct = false;
        if (ans !== undefined) {
            if (q.type === 'single') {
                correct = (ans[0] === q.correct);
            } else if (q.type === 'multi') {
                correct = JSON.stringify((ans || []).slice().sort()) === JSON.stringify(q.correct.slice().sort());
            } else if (q.type === 'truefalse') {
                let cnt = 0;
                q.items.forEach((it, i) => { if (ans[i] === it.correct) cnt++; });
                correct = (cnt === q.items.length);
            } else if (q.type === 'drag') {
                let ok = true;
                q.matches.forEach((match, i) => {
                    let uIndices = ans[i] || [];
                    let uTexts = uIndices.map(dIdx => q.draggables[dIdx] || dIdx).sort();
                    let targetTexts = match.slice().sort();
                    if (JSON.stringify(uTexts) !== JSON.stringify(targetTexts)) ok = false;
                });
                correct = ok;
            } else if (q.type === 'fill') {
                let ok = true;
                q.items.forEach((item, i) => {
                    let userVal = (ans[i] || '').toLowerCase();
                    if (!item.answers.some(a => a.toLowerCase() === userVal)) ok = false;
                });
                correct = ok;
            }
        }
        if (correct) {
            totalScore++;
            results[idx] = true;
        } else {
            results[idx] = false;
        }
    });

    updateNumbers();
    showResult();
}

function showDetail() {
    let d = document.getElementById('detailArea');
    let qs = getQ();
    d.innerHTML = '<h3 style="margin-bottom:16px;">📋 Chi tiết từng câu hỏi & Đối chiếu</h3>';

    qs.forEach((q, idx) => {
        let isCorrect = results[idx];
        let icon = isCorrect ? '✅' : '❌';
        let userText = 'Chưa làm';
        if (answers[idx]) {
            if (q.type === 'single') userText = q.opts[answers[idx][0]] || 'Chưa chọn';
            else if (q.type === 'multi') userText = answers[idx].map(i => q.opts[i]).join(', ');
            else if (q.type === 'truefalse') {
                let arr = [];
                q.items.forEach((it, i) => {
                    if (answers[idx][i] !== undefined) arr.push(\`\${i + 1}: \${answers[idx][i] ? 'Đúng' : 'Sai'}\`);
                });
                userText = arr.join('; ');
            } else if (q.type === 'drag') {
                let arr = [];
                q.items.forEach((it, i) => {
                    if (answers[idx][i]) {
                        let texts = answers[idx][i].map(dIdx => q.draggables[dIdx] || dIdx);
                        arr.push(\`[\${it} ➔ \${texts.join(', ')}]\`);
                    }
                });
                userText = arr.join('; ');
            } else if (q.type === 'fill') {
                userText = Object.values(answers[idx]).join(', ');
            }
        }

        let correctText = '';
        if (q.type === 'single') correctText = q.opts[q.correct];
        else if (q.type === 'multi') correctText = q.correct.map(i => q.opts[i]).join(', ');
        else if (q.type === 'truefalse') correctText = q.items.map((it, i) => \`\${i + 1}: \${it.correct ? 'Đúng' : 'Sai'}\`).join('; ');
        else if (q.type === 'drag') correctText = q.matches.map((m, i) => \`[\${q.items[i]} ➔ \${m.join(', ')}]\`).join('; ');
        else if (q.type === 'fill') correctText = q.items.map(it => it.answers.join(' / ')).join('; ');

        let div = document.createElement('div');
        div.className = \`review-item \${isCorrect ? 'correct' : 'wrong'}\`;
        div.innerHTML = \`
            <div><strong>\${icon} Câu \${idx + 1}:</strong> \${q.text}</div>
            <div style="margin-top:6px; color:var(--text-secondary);">📝 Bạn chọn: <strong style="color:var(--text-primary);">\${userText}</strong></div>
            <div style="margin-top:4px; color:var(--accent-emerald);">🎯 Đáp án đúng: <strong>\${correctText}</strong></div>
            <div style="margin-top:8px;">
                <button class="btn btn-glass" style="font-size:0.75rem; padding:4px 10px;" onclick="askAIForReviewQuestion(\${idx})">🤖 AI Phân Tích Chi Tiết Câu Này</button>
            </div>
        \`;
        d.appendChild(div);
    });
    d.style.display = 'flex';
}
`;

const oldSubmitRegex = /function submitQuiz\(\) \{[\s\S]*?d\.style\.display = 'flex';\s*\}/;
content = content.replace(oldSubmitRegex, newSubmitLogic);
console.log('Replaced submitQuiz & showDetail logic.');

fs.writeFileSync(targetPath, content, 'utf8');
console.log('Successfully wrote updated content to Ôn Trắc Nghiệm.html');
