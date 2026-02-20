// ==UserScript==
// @name         NovelAI Tag Manager (V18 - Import/Export)
// @namespace    http://tampermonkey.net/
// @version      18.0
// @description  txt 백업 파일 불러오기 기능 추가 + 실시간 동기화 + 드래그 순서 변경 + 요약 모드 통합
// @author       Gemini
// @match        https://novelai.net/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=novelai.net
// @updateURL    https://raw.githubusercontent.com/dhl02190219-cell/Novel-AI-TagManager/main/nai_tag_manager.user.js
// @downloadURL  https://raw.githubusercontent.com/dhl02190219-cell/Novel-AI-TagManager/main/nai_tag_manager.user.js
// @grant        GM_setValue
// @grant        GM_getValue
// @run-at       document-end
// ==/UserScript==

(function() {
    'use strict';

    // === 데이터 및 설정 ===
    const STORAGE_KEY = 'nai_custom_tags_v7'; 
    const UI_POS_KEY = 'nai_ui_position_v8';
    const BTN_POS_KEY = 'nai_btn_position_v11';
    const LAST_USED_KEY = 'nai_last_used_tag_v13';

    const CATEGORIES = ['main', 'appearance', 'background', 'pose'];
    const CATEGORY_NAMES = { 'main': '메인', 'appearance': '외형', 'background': '배경', 'pose': '동작' };

    let savedData = GM_getValue(STORAGE_KEY, { main: [], appearance: [], background: [], pose: [] });
    let uiState = GM_getValue(UI_POS_KEY, { top: '80px', left: 'auto', right: '20px', width: '320px', height: '500px' });
    let btnState = GM_getValue(BTN_POS_KEY, { top: '10px', left: 'auto', right: '100px' });
    let lastUsedTags = GM_getValue(LAST_USED_KEY, { main: '-', appearance: '-', background: '-', pose: '-' });

    let scrollStates = { main: 0, appearance: 0, background: 0, pose: 0 };
    let isCompact = false;
    let isVisible = false;
    let currentCategory = 'main';
    let searchQuery = '';
    let isSmartMode = GM_getValue('nai_smart_mode', true);
    let lastActiveInput = null;
    let isReorderMode = false;
    let draggedItemIndex = null;

    // === UI 스타일 ===
    const style = document.createElement('style');
    style.innerHTML = `
        #nai-tag-manager { position: fixed; background-color: #1a1a1d; border: 1px solid #555; border-radius: 8px; color: #eee; font-family: 'Segoe UI', sans-serif; z-index: 999999; box-shadow: 0 4px 20px rgba(0,0,0,0.8); display: none; flex-direction: column; min-width: 300px; resize: both; overflow: hidden; }
        #nai-tag-manager.ntm-compact { height: auto !important; resize: none !important; }
        .ntm-compact .ntm-search-box, .ntm-compact .ntm-tabs, .ntm-compact .ntm-content, .ntm-compact #ntm-add-btn { display: none !important; }
        #nai-tag-toggle { position: fixed; padding: 6px 12px; background-color: #3b3b42; color: white; border: 1px solid #555; border-radius: 4px; cursor: move; z-index: 1000000; font-weight: bold; font-size: 12px; user-select: none; box-shadow: 0 2px 5px rgba(0,0,0,0.5); }
        #nai-tag-toggle:hover { background-color: #52525b; border-color: #10b981; }
        .ntm-header { padding: 8px 10px; background: #222; border-bottom: 1px solid #444; display: flex; justify-content: space-between; align-items: center; cursor: move; user-select: none; flex-shrink: 0; }
        .ntm-title { font-weight: bold; font-size: 13px; color: #10b981; }
        .ntm-ctrl-btn { background: transparent; border: none; color: #aaa; cursor: pointer; font-size: 14px; padding: 0 5px; }
        .ntm-ctrl-btn:hover { color: white; }
        #ntm-body-wrapper { display: flex; flex-direction: column; flex: 1; overflow: hidden; }
        .ntm-status { font-size: 11px; color: #aaa; padding: 5px 10px; background: #1a1a1d; flex-shrink: 0; }
        .ntm-sub-bar { padding: 5px 10px; background: #1a1a1d; border-bottom: 1px solid #333; flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; }
        #ntm-reorder-btn { background: #333; color: white; border: 1px solid #555; border-radius: 4px; padding: 3px 8px; font-size: 11px; cursor: pointer; transition: 0.2s; }
        #ntm-reorder-btn.active { background: #10b981; color: white; border-color: #059669; font-weight: bold; }
        .ntm-last-used-box { padding: 8px 12px; background: #2a2a2d; border-bottom: 1px solid #444; font-size: 11px; color: #ccc; flex-shrink: 0; display: flex; align-items: center; flex-wrap: nowrap; overflow: hidden; white-space: nowrap; }
        .ntm-last-label { color: #888; margin-right: 5px; font-weight: bold; }
        .ntm-last-item { color: #10b981; font-weight: bold; margin: 0 2px; max-width: 60px; overflow: hidden; text-overflow: ellipsis; display: inline-block; vertical-align: bottom; cursor: help; }
        .ntm-last-sep { color: #555; margin: 0 2px; }
        .ntm-search-box { padding: 8px; background: #252528; border-bottom: 1px solid #333; flex-shrink: 0; }
        .ntm-search-input { width: 100%; background: #333; border: 1px solid #555; color: white; padding: 5px; border-radius: 4px; font-size: 12px; box-sizing: border-box; }
        .ntm-tabs { display: flex; background: #111; flex-shrink: 0; }
        .ntm-tab { flex: 1; padding: 10px 0; text-align: center; cursor: pointer; border: 1px solid #333; color: #888; font-size: 12px; }
        .ntm-tab.active { background: #333; color: #fff; border-bottom: 2px solid #10b981; font-weight: bold; }
        .ntm-content { padding: 10px; overflow-y: auto; flex: 1; min-height: 0; scrollbar-width: thin; }
        .ntm-row { display: flex; flex-direction: column; margin-bottom: 8px; background: #252528; padding: 6px; border-radius: 6px; border: 1px solid #444; transition: border 0.2s, opacity 0.2s; }
        .ntm-reorder-mode .ntm-input-tags { display: none !important; }
        .ntm-reorder-mode .ntm-btn-insert-big { display: none !important; }
        .ntm-reorder-mode .ntm-btn-play { display: none !important; }
        .ntm-drag-handle { display: none; cursor: grab; background: transparent; color: #888; font-size: 16px; align-items: center; justify-content: center; width: 20px; margin-right: 5px; user-select: none; }
        .ntm-reorder-mode .ntm-drag-handle { display: flex !important; }
        .ntm-row.dragging { opacity: 0.5; border: 2px dashed #10b981; }
        .ntm-row.drag-over { border-top: 3px solid #10b981; margin-top: 5px; } 
        .ntm-reorder-mode .ntm-input-name { cursor: default; } 
        .ntm-row-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
        .ntm-input-name { background: #333; border: 1px solid #555; color: white; padding: 4px; width: 100%; box-sizing: border-box; flex: 1; margin: 0 5px; font-size: 12px;}
        .ntm-input-tags { width: 100%; background: #333; color: #ccc; border: 1px solid #555; margin-bottom: 4px; min-height: 40px; padding: 4px; box-sizing: border-box; font-size: 11px; resize: vertical; }
        .ntm-btn-insert-big { background-color: #10b981; color: white; border: none; padding: 6px; width: 100%; cursor: pointer; font-weight: bold; border-radius: 4px; font-size: 12px; }
        .ntm-btn-insert-big:hover { background-color: #059669; }
        .ntm-btn-play { background: #10b981; border: none; color: white; width: 22px; height: 22px; border-radius: 4px; cursor: pointer; font-size: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
        .ntm-ctrls { display: flex; gap: 2px; }
        .ntm-mini-btn { background: #444; border: none; color: #ddd; width: 20px; height: 20px; border-radius: 3px; cursor: pointer; font-size: 10px; display: flex; align-items: center; justify-content: center; }
        .ntm-btn-del { background: #ef4444; color: white; margin-left: 5px; }
        .ntm-target-active { outline: 2px solid #10b981 !important; box-shadow: 0 0 8px #10b981 !important; transition: all 0.2s; }
        .ntm-content::-webkit-scrollbar { width: 6px; }
        .ntm-content::-webkit-scrollbar-thumb { background: #444; border-radius: 3px; }
        #nai-tag-manager::-webkit-resizer { background-color: transparent; }
        #nai-tag-manager::after { content: ''; position: absolute; bottom: 2px; right: 2px; width: 10px; height: 10px; background: linear-gradient(135deg, transparent 50%, #555 50%); pointer-events: none; }
        .ntm-compact::after { display: none; }
    `;
    document.head.appendChild(style);

    // === 숨겨진 파일 입력창 (불러오기 용도) ===
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.txt';
    fileInput.style.display = 'none';
    document.body.appendChild(fileInput);

    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const importedData = JSON.parse(event.target.result);
                // 데이터 유효성 검사 (메인, 외형 등이 존재하는지 확인)
                if (importedData && typeof importedData === 'object' && Array.isArray(importedData.main)) {
                    if (confirm('📂 파일을 불러오면 현재 저장된 태그가 모두 [삭제]되고 파일 내용으로 덮어씌워집니다.\n\n계속하시겠습니까?')) {
                        savedData = importedData;
                        GM_setValue(STORAGE_KEY, savedData);
                        renderUI();
                        alert('✨ 태그 목록을 성공적으로 불러왔습니다!');
                    }
                } else {
                    alert('⚠️ 올바른 백업 파일(novelai_tags_backup.txt)이 아닙니다.');
                }
            } catch (err) {
                alert('⚠️ 파일을 읽는 중 오류가 발생했습니다. 백업 파일이 손상되었거나 올바르지 않습니다.');
            }
            fileInput.value = ''; // 같은 파일을 다시 선택할 수 있도록 초기화
        };
        reader.readAsText(file);
    });

    // === 버튼 생성 ===
    const toggleBtn = document.createElement('button');
    toggleBtn.id = 'nai-tag-toggle';
    toggleBtn.textContent = 'Tag Manager V18';
    toggleBtn.style.top = btnState.top;
    if (btnState.left !== 'auto') toggleBtn.style.left = btnState.left;
    if (btnState.right !== 'auto') toggleBtn.style.right = btnState.right;
    document.body.appendChild(toggleBtn);

    let btnDrag = { active: false, startX: 0, startY: 0, initL: 0, initT: 0, hasMoved: false };
    toggleBtn.addEventListener('mousedown', (e) => {
        btnDrag.active = true; btnDrag.hasMoved = false;
        btnDrag.startX = e.clientX; btnDrag.startY = e.clientY;
        const rect = toggleBtn.getBoundingClientRect();
        btnDrag.initL = rect.left; btnDrag.initT = rect.top;
        toggleBtn.style.right = 'auto'; toggleBtn.style.left = rect.left + 'px'; toggleBtn.style.top = rect.top + 'px';
        e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
        if (btnDrag.active) {
            if (Math.abs(e.clientX - btnDrag.startX) > 3 || Math.abs(e.clientY - btnDrag.startY) > 3) btnDrag.hasMoved = true;
            toggleBtn.style.left = (btnDrag.initL + e.clientX - btnDrag.startX) + 'px';
            toggleBtn.style.top = (btnDrag.initT + e.clientY - btnDrag.startY) + 'px';
        }
    });
    document.addEventListener('mouseup', () => {
        if (btnDrag.active) {
            btnDrag.active = false;
            GM_setValue(BTN_POS_KEY, { top: toggleBtn.style.top, left: toggleBtn.style.left, right: 'auto' });
            if (!btnDrag.hasMoved) toggleUI();
        }
    });

    // === 메인 창 생성 ===
    const container = document.createElement('div');
    container.id = 'nai-tag-manager';
    container.style.top = uiState.top;
    if (uiState.left !== 'auto') container.style.left = uiState.left;
    if (uiState.right !== 'auto') container.style.right = uiState.right;
    container.style.width = uiState.width;
    container.style.height = uiState.height;

    container.innerHTML = `
        <div class="ntm-header" id="ntm-drag-header">
            <span class="ntm-title">:: Tag Manager</span>
            <div>
                <button class="ntm-ctrl-btn" id="ntm-load-file-btn" title="태그 불러오기 (txt 파일)">📂</button>
                <button class="ntm-ctrl-btn" id="ntm-save-file-btn" title="태그 백업 (다운로드)">💾</button>
                <button class="ntm-ctrl-btn" id="ntm-min-btn" title="요약 모드">－</button>
                <button class="ntm-ctrl-btn" id="ntm-close-btn" title="닫기">✕</button>
            </div>
        </div>
        <div id="ntm-body-wrapper">
            <div class="ntm-status" id="ntm-status-text">입력창을 클릭하여 타겟 지정...</div>
            <div class="ntm-sub-bar">
                <div>
                    <input type="checkbox" id="ntm-smart-mode" ${isSmartMode ? 'checked' : ''}>
                    <label for="ntm-smart-mode" style="color:#ccc; font-size:11px; cursor:pointer;">스마트 교체</label>
                </div>
                <button id="ntm-reorder-btn">↕️ 순서 변경</button>
            </div>
            <div class="ntm-last-used-box">
                <span class="ntm-last-label">Last:</span>
                <span id="ntm-last-main" class="ntm-last-item" title="메인">-</span><span class="ntm-last-sep">/</span>
                <span id="ntm-last-appearance" class="ntm-last-item" title="외형">-</span><span class="ntm-last-sep">/</span>
                <span id="ntm-last-background" class="ntm-last-item" title="배경">-</span><span class="ntm-last-sep">/</span>
                <span id="ntm-last-pose" class="ntm-last-item" title="동작">-</span>
            </div>
            <div class="ntm-search-box">
                <input type="text" id="ntm-search-input" class="ntm-search-input" placeholder="🔍 이름 또는 태그 검색...">
            </div>
            <div class="ntm-tabs" id="ntm-tabs"></div>
            <div class="ntm-content" id="ntm-content"></div>
            <button id="ntm-add-btn" style="padding:10px; background:#3b82f6; color:white; border:none; width:100%; font-weight:bold; cursor:pointer; flex-shrink:0;">+ 추가</button>
        </div>
    `;
    document.body.appendChild(container);

    updateLastUsedDisplay();

    // === 이벤트 핸들러 ===
    document.getElementById('ntm-close-btn').onclick = toggleUI;

    // ★ 파일 불러오기 버튼 연결
    document.getElementById('ntm-load-file-btn').onclick = () => {
        fileInput.click(); // 숨겨놓은 input type="file" 강제 클릭
    };

    // 파일 저장(백업) 버튼
    document.getElementById('ntm-save-file-btn').onclick = () => {
        const dataStr = JSON.stringify(savedData, null, 2);
        const blob = new Blob([dataStr], {type: "text/plain;charset=utf-8"});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = "novelai_tags_backup.txt"; a.click(); URL.revokeObjectURL(url);
    };

    document.getElementById('ntm-min-btn').onclick = () => {
        const btn = document.getElementById('ntm-min-btn');
        isCompact = !isCompact;
        if (isCompact) {
            if (container.style.height && container.style.height !== 'auto') uiState.height = container.style.height; 
            container.classList.add('ntm-compact'); btn.textContent = '□';
        } else {
            container.classList.remove('ntm-compact'); container.style.height = uiState.height || '500px'; btn.textContent = '－';
        }
    };

    document.getElementById('ntm-reorder-btn').onclick = () => {
        isReorderMode = !isReorderMode;
        const btn = document.getElementById('ntm-reorder-btn');
        if (isReorderMode) {
            btn.classList.add('active'); btn.textContent = '완료 (저장)';
            if (searchQuery !== '') { searchQuery = ''; document.getElementById('ntm-search-input').value = ''; }
        } else {
            btn.classList.remove('active'); btn.textContent = '↕️ 순서 변경';
        }
        renderUI();
    };

    const searchInput = document.getElementById('ntm-search-input');
    searchInput.oninput = (e) => { 
        searchQuery = e.target.value.toLowerCase();
        if (isReorderMode && searchQuery !== '') {
            isReorderMode = false;
            document.getElementById('ntm-reorder-btn').classList.remove('active');
            document.getElementById('ntm-reorder-btn').textContent = '↕️ 순서 변경';
        }
        renderUI(); 
    };

    const header = document.getElementById('ntm-drag-header');
    let winDrag = { active: false, startX: 0, startY: 0, initL: 0, initT: 0 };
    header.addEventListener('mousedown', (e) => {
        if (e.target.tagName === 'BUTTON') return;
        winDrag.active = true; winDrag.startX = e.clientX; winDrag.startY = e.clientY;
        const rect = container.getBoundingClientRect(); winDrag.initL = rect.left; winDrag.initT = rect.top;
        container.style.right = 'auto'; container.style.left = winDrag.initL + 'px'; container.style.top = winDrag.initT + 'px';
        document.body.style.userSelect = 'none';
    });
    document.addEventListener('mousemove', (e) => {
        if (!winDrag.active) return;
        const dx = e.clientX - winDrag.startX; const dy = e.clientY - winDrag.startY;
        container.style.left = (winDrag.initL + dx) + 'px'; container.style.top = (winDrag.initT + dy) + 'px';
    });
    document.addEventListener('mouseup', () => {
        if (winDrag.active) { winDrag.active = false; document.body.style.userSelect = ''; saveUIState(); }
    });

    new ResizeObserver(() => { if (!isCompact && isVisible) saveUIState(); }).observe(container);
    function saveUIState() {
        if (isCompact) return; 
        uiState = { top: container.style.top, left: container.style.left, right: container.style.right, width: container.style.width, height: container.style.height };
        GM_setValue(UI_POS_KEY, uiState);
    }

    document.getElementById('ntm-smart-mode').addEventListener('change', (e) => { isSmartMode = e.target.checked; GM_setValue('nai_smart_mode', isSmartMode); });
    
    document.addEventListener('focusin', function(e) {
        const target = e.target;
        const isEditable = target.tagName === 'TEXTAREA' || (target.tagName === 'INPUT' && target.type === 'text') || target.isContentEditable;
        if (isEditable && !target.closest('#nai-tag-manager')) {
            if (lastActiveInput) lastActiveInput.classList.remove('ntm-target-active');
            lastActiveInput = target; target.classList.add('ntm-target-active');
            const statusText = document.getElementById('ntm-status-text');
            statusText.textContent = `✅ 타겟 감지됨! (Insert 가능)`; statusText.style.color = '#10b981';
        }
    });

    function toggleUI() {
        isVisible = !isVisible;
        container.style.display = isVisible ? 'flex' : 'none';
        if (isVisible) renderUI();
    }

    function updateLastUsedDisplay() {
        const els = {
            main: document.getElementById('ntm-last-main'),
            appearance: document.getElementById('ntm-last-appearance'),
            background: document.getElementById('ntm-last-background'),
            pose: document.getElementById('ntm-last-pose')
        };
        if (els.main) {
            els.main.textContent = lastUsedTags.main || '-'; els.main.title = lastUsedTags.main || '-';
            els.appearance.textContent = lastUsedTags.appearance || '-'; els.appearance.title = lastUsedTags.appearance || '-';
            els.background.textContent = lastUsedTags.background || '-'; els.background.title = lastUsedTags.background || '-';
            els.pose.textContent = lastUsedTags.pose || '-'; els.pose.title = lastUsedTags.pose || '-';
        }
    }

    function renderUI() {
        updateLastUsedDisplay();
        
        const content = document.getElementById('ntm-content');
        if (isReorderMode) container.classList.add('ntm-reorder-mode');
        else container.classList.remove('ntm-reorder-mode');

        const tabsContainer = document.getElementById('ntm-tabs');
        tabsContainer.innerHTML = '';
        CATEGORIES.forEach(cat => {
            const tab = document.createElement('div');
            tab.className = `ntm-tab ${currentCategory === cat ? 'active' : ''}`;
            tab.textContent = CATEGORY_NAMES[cat];
            tab.onclick = () => { 
                if (content) scrollStates[currentCategory] = content.scrollTop;
                currentCategory = cat; 
                if(isReorderMode) document.getElementById('ntm-reorder-btn').click();
                else renderUI(); 
            };
            tabsContainer.appendChild(tab);
        });

        if (content && content.scrollTop > 0) scrollStates[currentCategory] = content.scrollTop;
        content.innerHTML = '';
        
        const list = savedData[currentCategory];
        const filteredList = list.map((item, index) => ({ ...item, originalIndex: index }))
                                 .filter(item => item.name.toLowerCase().includes(searchQuery) || item.tags.toLowerCase().includes(searchQuery));

        if (filteredList.length === 0) content.innerHTML = `<div style="padding:20px; text-align:center; color:#555; font-size:12px;">결과 없음</div>`;

        filteredList.forEach((itemObj) => {
            const { name, tags, originalIndex } = itemObj;
            const row = document.createElement('div');
            row.className = 'ntm-row';
            const showOrderBtns = searchQuery === '';
            
            row.innerHTML = `
                <div class="ntm-row-header">
                    <div class="ntm-drag-handle" title="드래그로 순서 변경">☰</div>
                    <button class="ntm-btn-play" title="입력">▶</button>
                    <input class="ntm-input-name" placeholder="이름" value="${name}" ${isReorderMode ? 'readonly style="cursor:grab;"' : ''}>
                    <div class="ntm-ctrls">
                        ${showOrderBtns ? `<button class="ntm-mini-btn ntm-btn-up">▲</button><button class="ntm-mini-btn ntm-btn-down">▼</button>` : ''}
                        <button class="ntm-mini-btn ntm-btn-del">X</button>
                    </div>
                </div>
                <textarea class="ntm-input-tags" placeholder="태그...">${tags}</textarea>
                <button class="ntm-btn-insert-big">입력 (Insert)</button>
            `;
            
            if(!isReorderMode) {
                row.querySelector('.ntm-input-name').oninput = (e) => { savedData[currentCategory][originalIndex].name = e.target.value; GM_setValue(STORAGE_KEY, savedData); };
                row.querySelector('.ntm-input-tags').oninput = (e) => { savedData[currentCategory][originalIndex].tags = e.target.value; GM_setValue(STORAGE_KEY, savedData); };
            }
            
            const handleInsert = (e) => {
                e.preventDefault(); e.stopPropagation();
                
                const currentItem = savedData[currentCategory][originalIndex];
                const latestName = currentItem.name || '이름 없음';
                const latestTags = currentItem.tags || '';

                lastUsedTags[currentCategory] = latestName;
                GM_setValue(LAST_USED_KEY, lastUsedTags); 
                updateLastUsedDisplay(); 
                
                injectText(latestTags);
            };

            row.querySelector('.ntm-btn-play').onclick = handleInsert;
            row.querySelector('.ntm-btn-insert-big').onclick = handleInsert;

            if (showOrderBtns) {
                row.querySelector('.ntm-btn-up').onclick = () => moveItem(originalIndex, -1);
                row.querySelector('.ntm-btn-down').onclick = () => moveItem(originalIndex, 1);
            }
            row.querySelector('.ntm-btn-del').onclick = () => { if(confirm('삭제?')) { savedData[currentCategory].splice(originalIndex, 1); GM_setValue(STORAGE_KEY, savedData); renderUI(); } };
            
            if (isReorderMode && showOrderBtns) {
                row.draggable = true;
                row.dataset.index = originalIndex;
                row.addEventListener('dragstart', (e) => { draggedItemIndex = originalIndex; e.currentTarget.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', ''); });
                row.addEventListener('dragover', (e) => { e.preventDefault(); const targetRow = e.currentTarget; if (targetRow.dataset.index != draggedItemIndex) { targetRow.classList.add('drag-over'); } });
                row.addEventListener('dragleave', (e) => { e.currentTarget.classList.remove('drag-over'); });
                row.addEventListener('drop', (e) => {
                    e.stopPropagation(); e.currentTarget.classList.remove('drag-over');
                    const targetIndex = parseInt(e.currentTarget.dataset.index);
                    if (draggedItemIndex !== null && draggedItemIndex !== targetIndex) {
                        const list = savedData[currentCategory];
                        const movedItem = list.splice(draggedItemIndex, 1)[0];
                        list.splice(targetIndex, 0, movedItem);
                        GM_setValue(STORAGE_KEY, savedData); renderUI();
                    }
                });
                row.addEventListener('dragend', (e) => { e.currentTarget.classList.remove('dragging'); draggedItemIndex = null; });
            }
            content.appendChild(row);
        });
        if (scrollStates[currentCategory] !== undefined) content.scrollTop = scrollStates[currentCategory];
    }

    function moveItem(index, direction) {
        const content = document.getElementById('ntm-content');
        if (content) scrollStates[currentCategory] = content.scrollTop;
        const list = savedData[currentCategory];
        const newIndex = index + direction;
        if (newIndex >= 0 && newIndex < list.length) {
            const temp = list[index]; list[index] = list[newIndex]; list[newIndex] = temp;
            GM_setValue(STORAGE_KEY, savedData); renderUI();
        }
    }

    document.getElementById('ntm-add-btn').onclick = () => {
        if(isReorderMode) document.getElementById('ntm-reorder-btn').click();
        searchQuery = ''; document.getElementById('ntm-search-input').value = '';
        savedData[currentCategory].push({ name: '', tags: '' });
        GM_setValue(STORAGE_KEY, savedData); renderUI();
        setTimeout(() => { document.getElementById('ntm-content').scrollTop = 99999; }, 50);
    };

    function injectText(tags) {
        if (!lastActiveInput || !lastActiveInput.isConnected) { alert("⚠️ 입력할 곳을 클릭해주세요!"); return; }
        lastActiveInput.focus();
        let currentVal = lastActiveInput.value !== undefined ? lastActiveInput.value : lastActiveInput.textContent;
        let finalVal = currentVal;
        const catName = CATEGORY_NAMES[currentCategory];
        const markerStart = `/// [${catName}] ///`; const markerEnd = `/// [/${catName}] ///`; const newBlock = ` ${markerStart} ${tags} ${markerEnd} `;
        if (isSmartMode) {
            const s = markerStart.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&'); const e = markerEnd.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
            const regex = new RegExp(s + '[\\s\\S]*?' + e, 'g');
            if (regex.test(currentVal)) finalVal = currentVal.replace(regex, newBlock);
            else { if (finalVal.length > 0 && !finalVal.trim().endsWith(',')) finalVal += ','; finalVal += newBlock; }
        } else {
            if (finalVal.length > 0 && !finalVal.trim().endsWith(',')) finalVal += ','; finalVal += ' ' + tags;
        }
        try { document.execCommand('selectAll', false, null); document.execCommand('insertText', false, finalVal); }
        catch (err) { lastActiveInput.value = finalVal; lastActiveInput.dispatchEvent(new Event('input', { bubbles: true })); }
        const statusText = document.getElementById('ntm-status-text'); statusText.textContent = "✨ 입력 완료!";
        setTimeout(() => { statusText.textContent = "입력창을 클릭하여 타겟 지정..."; }, 2000);
    }
})();
