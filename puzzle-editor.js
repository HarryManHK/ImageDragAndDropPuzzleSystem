// ========== 全局狀態管理 ==========
const state = {
    mode: 'edit', // 'edit' or 'play'
    imageData: null, // base64 圖片數據
    imageWidth: 800,
    imageHeight: 600,
    options: [], // { label: 'A', text: 'Option A' }
    dropzones: [], // { id, number, x, y, width, height, answer }
    gameState: {
        instantCheck: false,
        userAnswers: {} // dropzoneId: optionLabel
    }
};

// ========== 初始化 ==========
document.addEventListener('DOMContentLoaded', () => {
    loadFromLocalStorage();
    initEventListeners();
    renderEditMode();
    renderPlayMode();
    
    // 監聽窗口大小變化
    window.addEventListener('resize', handleResize);
});

// 處理窗口大小變化
let resizeTimer;
function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
        if (state.mode === 'play') {
            renderPlayMode();
        }
    }, 250);
}

// ========== 事件監聽器 ==========
function initEventListeners() {
    // 模式切換
    document.getElementById('edit-mode-btn').addEventListener('click', () => switchMode('edit'));
    document.getElementById('play-mode-btn').addEventListener('click', () => switchMode('play'));
    
    // 圖片上傳
    document.getElementById('image-upload').addEventListener('change', handleImageUpload);
    document.getElementById('apply-size-btn').addEventListener('click', applyImageSize);
    document.getElementById('image-width').addEventListener('change', updateImageSizeInputs);
    document.getElementById('image-height').addEventListener('change', updateImageSizeInputs);
    
    // 選項管理
    document.getElementById('add-option-btn').addEventListener('click', addOption);
    
    // 拖放區域管理
    document.getElementById('add-dropzone-btn').addEventListener('click', startAddingDropzone);
    
    // 配置管理
    document.getElementById('save-config-btn').addEventListener('click', saveToLocalStorage);
    document.getElementById('export-config-btn').addEventListener('click', exportConfig);
    document.getElementById('import-config-btn').addEventListener('click', () => {
        document.getElementById('import-file').click();
    });
    document.getElementById('import-file').addEventListener('change', importConfig);
    
    // 系統管理
    document.getElementById('reset-all-btn').addEventListener('click', resetAllConfig);
    document.getElementById('clear-storage-btn').addEventListener('click', clearLocalStorage);
    
    // 彈窗控制
    document.getElementById('modal-save-btn').addEventListener('click', saveDropzoneEdit);
    document.getElementById('modal-delete-btn').addEventListener('click', deleteDropzone);
    document.getElementById('modal-cancel-btn').addEventListener('click', closeModal);
    
    // 遊戲控制
    document.getElementById('check-answer-btn').addEventListener('click', checkAnswers);
    document.getElementById('reset-game-btn').addEventListener('click', resetGame);
    document.getElementById('toggle-instant-btn').addEventListener('click', toggleInstantCheck);
}

// ========== 模式切換 ==========
function switchMode(mode) {
    state.mode = mode;
    
    // 更新按鈕狀態
    document.getElementById('edit-mode-btn').classList.toggle('active', mode === 'edit');
    document.getElementById('play-mode-btn').classList.toggle('active', mode === 'play');
    
    // 更新顯示
    document.getElementById('edit-mode').classList.toggle('active', mode === 'edit');
    document.getElementById('play-mode').classList.toggle('active', mode === 'play');
    
    if (mode === 'play') {
        renderPlayMode();
    }
}

// ========== 圖片處理 ==========
function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        state.imageData = event.target.result;
        renderEditCanvas();
    };
    reader.readAsDataURL(file);
}

function applyImageSize() {
    state.imageWidth = parseInt(document.getElementById('image-width').value);
    state.imageHeight = parseInt(document.getElementById('image-height').value);
    renderEditCanvas();
    renderPlayMode();
}

function updateImageSizeInputs() {
    state.imageWidth = parseInt(document.getElementById('image-width').value);
    state.imageHeight = parseInt(document.getElementById('image-height').value);
}

// ========== 選項管理 ==========
function addOption() {
    const label = document.getElementById('option-label').value.trim();
    const text = document.getElementById('option-text').value.trim();
    
    if (!label || !text) {
        alert('請填寫選項標籤和文字！');
        return;
    }
    
    // 檢查是否重複
    if (state.options.find(opt => opt.label === label)) {
        alert('選項標籤已存在！');
        return;
    }
    
    state.options.push({ label, text });
    
    // 清空輸入
    document.getElementById('option-label').value = '';
    document.getElementById('option-text').value = '';
    
    renderOptionsList();
    renderPlayMode();
    updateModalAnswerOptions(); // 更新模態窗口的選項列表
}

function deleteOption(label) {
    if (!confirm(`確定要刪除選項 ${label} 嗎？`)) return;
    
    state.options = state.options.filter(opt => opt.label !== label);
    renderOptionsList();
    renderPlayMode();
    updateModalAnswerOptions(); // 更新模態窗口的選項列表
}

function renderOptionsList() {
    const container = document.getElementById('options-list');
    
    if (state.options.length === 0) {
        container.innerHTML = '<p class="hint">請新增選項...</p>';
        return;
    }
    
    container.innerHTML = state.options.map(opt => `
        <div class="option-item">
            <span>(${opt.label}) ${opt.text}</span>
            <button class="delete-option" onclick="deleteOption('${opt.label}')">刪除</button>
        </div>
    `).join('');
}

// ========== 編輯畫布渲染 ==========
function renderEditCanvas() {
    const canvas = document.getElementById('edit-canvas');
    
    if (!state.imageData) {
        canvas.innerHTML = '<div class="placeholder">請上傳圖片開始編輯</div>';
        canvas.style.width = '400px';
        canvas.style.height = '300px';
        return;
    }
    
    canvas.style.width = state.imageWidth + 'px';
    canvas.style.height = state.imageHeight + 'px';
    
    canvas.innerHTML = `<img src="${state.imageData}" alt="Puzzle Image">`;
    
    // 渲染所有拖放區域
    state.dropzones.forEach(dz => {
        const dzElement = createEditDropzone(dz);
        canvas.appendChild(dzElement);
    });
}

// ========== 拖放區域管理 ==========
let addingDropzone = false;
let dragStartPos = null;
let tempDropzone = null;
let drawHandlers = {
    mousedown: null,
    mousemove: null,
    mouseup: null
};

function startAddingDropzone() {
    if (!state.imageData) {
        alert('請先上傳圖片！');
        return;
    }
    
    addingDropzone = true;
    const canvas = document.getElementById('edit-canvas');
    canvas.style.cursor = 'crosshair';
    
    alert('現在可以在圖片上拖動鼠標創建區域了！');
    
    // 移除舊的事件監聽器
    if (drawHandlers.mousedown) {
        canvas.removeEventListener('mousedown', drawHandlers.mousedown);
    }
    
    // 創建新的事件處理器
    drawHandlers.mousedown = function(e) {
        // 如果點擊的是已存在的dropzone，不處理
        if (e.target.classList.contains('edit-dropzone') || 
            e.target.classList.contains('resize-handle')) {
            return;
        }
        
        onDropzoneDrawStart(e);
    };
    
    canvas.addEventListener('mousedown', drawHandlers.mousedown);
}

function onDropzoneDrawStart(e) {
    if (!addingDropzone) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    const canvas = document.getElementById('edit-canvas');
    const rect = canvas.getBoundingClientRect();
    
    dragStartPos = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
    
    // 創建臨時拖放區域
    tempDropzone = document.createElement('div');
    tempDropzone.className = 'edit-dropzone';
    tempDropzone.style.left = dragStartPos.x + 'px';
    tempDropzone.style.top = dragStartPos.y + 'px';
    tempDropzone.style.width = '0px';
    tempDropzone.style.height = '0px';
    tempDropzone.style.pointerEvents = 'none'; // 防止干擾鼠標事件
    tempDropzone.textContent = '拖動創建...';
    canvas.appendChild(tempDropzone);
    
    // 移除舊的事件監聽器
    if (drawHandlers.mousemove) {
        document.removeEventListener('mousemove', drawHandlers.mousemove);
    }
    if (drawHandlers.mouseup) {
        document.removeEventListener('mouseup', drawHandlers.mouseup);
    }
    
    drawHandlers.mousemove = function(e) { onDropzoneDrawMove(e); };
    drawHandlers.mouseup = function(e) { onDropzoneDrawEnd(e); };
    
    document.addEventListener('mousemove', drawHandlers.mousemove);
    document.addEventListener('mouseup', drawHandlers.mouseup);
}

function onDropzoneDrawMove(e) {
    if (!tempDropzone || !dragStartPos) return;
    
    const canvas = document.getElementById('edit-canvas');
    const rect = canvas.getBoundingClientRect();
    
    const currentX = e.clientX - rect.left;
    const currentY = e.clientY - rect.top;
    
    const width = Math.abs(currentX - dragStartPos.x);
    const height = Math.abs(currentY - dragStartPos.y);
    const left = Math.min(currentX, dragStartPos.x);
    const top = Math.min(currentY, dragStartPos.y);
    
    tempDropzone.style.left = left + 'px';
    tempDropzone.style.top = top + 'px';
    tempDropzone.style.width = width + 'px';
    tempDropzone.style.height = height + 'px';
}

function onDropzoneDrawEnd(e) {
    const canvas = document.getElementById('edit-canvas');
    
    // 移除事件監聽器
    if (drawHandlers.mousedown) {
        canvas.removeEventListener('mousedown', drawHandlers.mousedown);
    }
    if (drawHandlers.mousemove) {
        document.removeEventListener('mousemove', drawHandlers.mousemove);
    }
    if (drawHandlers.mouseup) {
        document.removeEventListener('mouseup', drawHandlers.mouseup);
    }
    
    if (tempDropzone) {
        const width = parseFloat(tempDropzone.style.width);
        const height = parseFloat(tempDropzone.style.height);
        
        // 只有當區域足夠大時才創建
        if (width > 20 && height > 20) {
            const newDropzone = {
                id: 'dz-' + Date.now(),
                number: state.dropzones.length + 1,
                x: (parseFloat(tempDropzone.style.left) / state.imageWidth * 100).toFixed(1),
                y: (parseFloat(tempDropzone.style.top) / state.imageHeight * 100).toFixed(1),
                width: (width / state.imageWidth * 100).toFixed(1),
                height: (height / state.imageHeight * 100).toFixed(1),
                answer: [] // 改為數組，支持多個答案
            };
            
            state.dropzones.push(newDropzone);
            renderEditCanvas();
            renderDropzoneList();
            
            alert('區域創建成功！點擊區域可以編輯。');
        } else {
            alert('區域太小，請重新創建。');
        }
        
        tempDropzone.remove();
    }
    
    addingDropzone = false;
    dragStartPos = null;
    tempDropzone = null;
    canvas.style.cursor = 'default';
    
    drawHandlers = {
        mousedown: null,
        mousemove: null,
        mouseup: null
    };
}

function createEditDropzone(dz) {
    const element = document.createElement('div');
    element.className = 'edit-dropzone';
    element.id = dz.id;
    element.style.left = dz.x + '%';
    element.style.top = dz.y + '%';
    element.style.width = dz.width + '%';
    element.style.height = dz.height + '%';
    
    // 支持顯示多個答案
    const answers = Array.isArray(dz.answer) ? dz.answer : (dz.answer ? [dz.answer] : []);
    const answerText = answers.length > 0 ? ' → ' + answers.join(', ') : '';
    element.textContent = `(${dz.number})${answerText}`;
    element.style.pointerEvents = 'auto';
    
    // 拖動功能
    makeDraggable(element, dz);
    
    // 調整大小手柄
    const resizeHandle = document.createElement('div');
    resizeHandle.className = 'resize-handle se';
    element.appendChild(resizeHandle);
    makeResizable(element, dz, resizeHandle);
    
    return element;
}

function makeDraggable(element, dz) {
    let isDragging = false;
    let hasMoved = false;
    let startX, startY, startLeft, startTop;
    
    element.addEventListener('mousedown', (e) => {
        if (e.target.classList.contains('resize-handle')) return;
        
        isDragging = true;
        hasMoved = false;
        startX = e.clientX;
        startY = e.clientY;
        startLeft = parseFloat(dz.x);
        startTop = parseFloat(dz.y);
        
        e.preventDefault();
        e.stopPropagation();
        
        const onMouseMove = (e) => {
            if (!isDragging) return;
            
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;
            
            // 如果移動超過5像素，才認為是拖動
            if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
                hasMoved = true;
                element.style.cursor = 'grabbing';
            }
            
            if (hasMoved) {
                const newX = startLeft + (deltaX / state.imageWidth * 100);
                const newY = startTop + (deltaY / state.imageHeight * 100);
                
                dz.x = Math.max(0, Math.min(100 - parseFloat(dz.width), newX)).toFixed(1);
                dz.y = Math.max(0, Math.min(100 - parseFloat(dz.height), newY)).toFixed(1);
                
                element.style.left = dz.x + '%';
                element.style.top = dz.y + '%';
            }
        };
        
        const onMouseUp = (e) => {
            isDragging = false;
            element.style.cursor = 'move';
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
            
            // 如果沒有移動，則認為是點擊，打開編輯窗口
            if (!hasMoved) {
                openDropzoneModal(dz);
            }
        };
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
}

function makeResizable(element, dz, handle) {
    let isResizing = false;
    let startX, startY, startWidth, startHeight;
    
    handle.addEventListener('mousedown', (e) => {
        isResizing = true;
        startX = e.clientX;
        startY = e.clientY;
        startWidth = parseFloat(dz.width);
        startHeight = parseFloat(dz.height);
        
        e.stopPropagation();
        e.preventDefault();
        
        const onMouseMove = (e) => {
            if (!isResizing) return;
            
            const deltaX = e.clientX - startX;
            const deltaY = e.clientY - startY;
            
            const newWidth = startWidth + (deltaX / state.imageWidth * 100);
            const newHeight = startHeight + (deltaY / state.imageHeight * 100);
            
            dz.width = Math.max(5, Math.min(100 - parseFloat(dz.x), newWidth)).toFixed(1);
            dz.height = Math.max(5, Math.min(100 - parseFloat(dz.y), newHeight)).toFixed(1);
            
            element.style.width = dz.width + '%';
            element.style.height = dz.height + '%';
            
            // 更新文本顯示（支持多個答案）
            const answers = Array.isArray(dz.answer) ? dz.answer : (dz.answer ? [dz.answer] : []);
            const answerText = answers.length > 0 ? ' → ' + answers.join(', ') : '';
            element.childNodes[0].nodeValue = `(${dz.number})${answerText}`;
        };
        
        const onMouseUp = () => {
            isResizing = false;
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };
        
        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    });
}

function renderDropzoneList() {
    const container = document.getElementById('dropzone-list');
    
    if (state.dropzones.length === 0) {
        container.innerHTML = '';
        return;
    }
    
    container.innerHTML = state.dropzones.map(dz => {
        const answers = Array.isArray(dz.answer) ? dz.answer : (dz.answer ? [dz.answer] : []);
        const answerText = answers.length > 0 ? '答案: ' + answers.join(', ') : '未設定答案';
        return `<div class="dropzone-item">區域 ${dz.number}: ${answerText}</div>`;
    }).join('');
}

// ========== 彈窗管理 ==========
let currentEditingDropzone = null;

// 更新模態窗口的答案選項列表
function updateModalAnswerOptions() {
    const select = document.getElementById('modal-dropzone-answer');
    
    if (state.options.length === 0) {
        select.innerHTML = '<option value="" disabled>請先創建選項...</option>';
        select.disabled = true;
        return;
    }
    
    select.disabled = false;
    select.innerHTML = state.options.map(opt => 
        `<option value="${opt.label}">(${opt.label}) ${opt.text}</option>`
    ).join('');
}

function openDropzoneModal(dz) {
    currentEditingDropzone = dz;
    
    // 更新選項列表
    updateModalAnswerOptions();
    
    document.getElementById('modal-dropzone-number').value = dz.number;
    document.getElementById('modal-dropzone-x').value = dz.x;
    document.getElementById('modal-dropzone-y').value = dz.y;
    document.getElementById('modal-dropzone-width').value = dz.width;
    document.getElementById('modal-dropzone-height').value = dz.height;
    
    // 設定已選中的答案（支持多個）
    const select = document.getElementById('modal-dropzone-answer');
    const answers = Array.isArray(dz.answer) ? dz.answer : (dz.answer ? [dz.answer] : []);
    
    // 清除所有選中狀態
    Array.from(select.options).forEach(option => {
        option.selected = false;
    });
    
    // 設定選中狀態
    answers.forEach(answer => {
        Array.from(select.options).forEach(option => {
            if (option.value === answer) {
                option.selected = true;
            }
        });
    });
    
    document.getElementById('dropzone-modal').classList.add('active');
}

function closeModal() {
    document.getElementById('dropzone-modal').classList.remove('active');
    currentEditingDropzone = null;
}

function saveDropzoneEdit() {
    if (!currentEditingDropzone) return;
    
    currentEditingDropzone.number = parseInt(document.getElementById('modal-dropzone-number').value);
    
    // 獲取所有選中的答案
    const select = document.getElementById('modal-dropzone-answer');
    const selectedAnswers = Array.from(select.selectedOptions).map(option => option.value);
    currentEditingDropzone.answer = selectedAnswers;
    
    currentEditingDropzone.x = parseFloat(document.getElementById('modal-dropzone-x').value).toFixed(1);
    currentEditingDropzone.y = parseFloat(document.getElementById('modal-dropzone-y').value).toFixed(1);
    currentEditingDropzone.width = parseFloat(document.getElementById('modal-dropzone-width').value).toFixed(1);
    currentEditingDropzone.height = parseFloat(document.getElementById('modal-dropzone-height').value).toFixed(1);
    
    renderEditCanvas();
    renderDropzoneList();
    closeModal();
}

function deleteDropzone() {
    if (!currentEditingDropzone) return;
    
    if (!confirm('確定要刪除此拖放區域嗎？')) return;
    
    state.dropzones = state.dropzones.filter(dz => dz.id !== currentEditingDropzone.id);
    
    // 重新編號
    state.dropzones.forEach((dz, index) => {
        dz.number = index + 1;
    });
    
    renderEditCanvas();
    renderDropzoneList();
    closeModal();
}

// ========== 遊戲模式 ==========
function renderPlayMode() {
    if (!state.imageData || state.options.length === 0 || state.dropzones.length === 0) {
        document.getElementById('play-options-container').innerHTML = '<p class="hint">請先在編輯模式創建拼圖</p>';
        document.getElementById('game-canvas').innerHTML = '<div class="placeholder">請先在編輯模式創建拼圖</div>';
        return;
    }
    
    renderPlayOptions();
    renderGameCanvas();
}

function renderPlayOptions() {
    const container = document.getElementById('play-options-container');
    
    // 隨機打亂選項順序
    const shuffledOptions = shuffleArray([...state.options]);
    
    container.innerHTML = shuffledOptions.map(opt => `
        <div class="play-draggable" draggable="true" data-label="${opt.label}" id="play-opt-${opt.label}">
            (${opt.label}) ${opt.text}
        </div>
    `).join('');
    
    // 添加拖動事件
    container.querySelectorAll('.play-draggable').forEach(elem => {
        elem.addEventListener('dragstart', onDragStart);
        elem.addEventListener('dragend', onDragEnd);
    });
}

// Fisher-Yates 洗牌算法 - 隨機打亂數組
function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function renderGameCanvas() {
    const canvas = document.getElementById('game-canvas');
    
    // 檢測是否為移動設備
    const isMobile = window.innerWidth <= 768;
    
    if (isMobile) {
        // 移動設備：使用響應式寬度
        canvas.style.width = '100%';
        canvas.style.height = 'auto';
        canvas.style.maxWidth = '100%';
    } else {
        // 桌面設備：使用固定寬度
        canvas.style.width = state.imageWidth + 'px';
        canvas.style.height = state.imageHeight + 'px';
    }
    
    canvas.innerHTML = `<img src="${state.imageData}" alt="Puzzle Image">`;
    
    // 渲染所有拖放區域
    state.dropzones.forEach(dz => {
        const dzElement = createGameDropzone(dz);
        canvas.appendChild(dzElement);
    });
}

function createGameDropzone(dz) {
    const element = document.createElement('div');
    element.className = 'game-dropzone';
    element.id = 'game-' + dz.id;
    element.setAttribute('data-dropzone-id', dz.id);
    
    // 支持多個答案，存儲為JSON字符串
    const answers = Array.isArray(dz.answer) ? dz.answer : (dz.answer ? [dz.answer] : []);
    element.setAttribute('data-answer', JSON.stringify(answers));
    
    element.style.left = dz.x + '%';
    element.style.top = dz.y + '%';
    element.style.width = dz.width + '%';
    element.style.height = dz.height + '%';
    
    const userAnswer = state.gameState.userAnswers[dz.id];
    element.textContent = userAnswer ? `(${userAnswer})` : `(${dz.number}) 拖放到此`;
    
    // 拖放事件
    element.addEventListener('dragover', onDragOver);
    element.addEventListener('drop', onDrop);
    element.addEventListener('dragleave', onDragLeave);
    
    // 雙擊清空
    element.addEventListener('dblclick', () => {
        const label = state.gameState.userAnswers[dz.id];
        if (label) {
            delete state.gameState.userAnswers[dz.id];
            const optElem = document.getElementById('play-opt-' + label);
            if (optElem) optElem.classList.remove('hidden');
            element.textContent = `(${dz.number}) 拖放到此`;
            element.className = 'game-dropzone';
        }
    });
    
    return element;
}

let draggedElement = null;

function onDragStart(e) {
    draggedElement = e.target;
    e.target.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', e.target.getAttribute('data-label'));
}

function onDragEnd(e) {
    e.target.classList.remove('dragging');
    draggedElement = null;
}

function onDragOver(e) {
    e.preventDefault();
    
    const dropzoneId = e.target.getAttribute('data-dropzone-id');
    
    // 檢查是否已經有答案
    if (state.gameState.userAnswers[dropzoneId]) {
        // 已有答案，顯示禁止放置
        e.dataTransfer.dropEffect = 'none';
        e.target.classList.add('occupied');
        e.target.classList.remove('hovered');
    } else {
        // 空白區域，可以放置
        e.dataTransfer.dropEffect = 'move';
        e.target.classList.add('hovered');
        e.target.classList.remove('occupied');
    }
}

function onDragLeave(e) {
    e.target.classList.remove('hovered');
    e.target.classList.remove('occupied');
}

function onDrop(e) {
    e.preventDefault();
    e.target.classList.remove('hovered');
    
    const label = e.dataTransfer.getData('text/plain');
    const dropzoneId = e.target.getAttribute('data-dropzone-id');
    
    if (!label || !dropzoneId) return;
    
    // 檢查是否已經有答案
    if (state.gameState.userAnswers[dropzoneId]) {
        // 已經有答案，不允許放置
        alert('此區域已有答案！\n請先雙擊清空，或拖放到其他空白區域。');
        return;
    }
    
    // 記錄答案
    state.gameState.userAnswers[dropzoneId] = label;
    
    // 更新顯示
    const option = state.options.find(opt => opt.label === label);
    e.target.textContent = option ? `(${label}) ${option.text}` : `(${label})`;
    
    // 隱藏選項
    if (draggedElement) {
        draggedElement.classList.add('hidden');
    }
    
    // 即時檢查
    if (state.gameState.instantCheck) {
        checkSingleAnswer(e.target);
    }
}

function checkSingleAnswer(dropzoneElement) {
    const dropzoneId = dropzoneElement.getAttribute('data-dropzone-id');
    const correctAnswersStr = dropzoneElement.getAttribute('data-answer');
    const correctAnswers = JSON.parse(correctAnswersStr || '[]');
    const userAnswer = state.gameState.userAnswers[dropzoneId];
    
    dropzoneElement.classList.remove('correct', 'incorrect', 'empty');
    
    if (!userAnswer) {
        dropzoneElement.classList.add('empty');
    } else if (correctAnswers.includes(userAnswer)) {
        dropzoneElement.classList.add('correct');
    } else {
        dropzoneElement.classList.add('incorrect');
    }
}

function checkAnswers() {
    let correct = 0;
    let total = state.dropzones.length;
    
    document.querySelectorAll('.game-dropzone').forEach(elem => {
        const dropzoneId = elem.getAttribute('data-dropzone-id');
        const correctAnswersStr = elem.getAttribute('data-answer');
        const correctAnswers = JSON.parse(correctAnswersStr || '[]');
        const userAnswer = state.gameState.userAnswers[dropzoneId];
        
        elem.classList.remove('correct', 'incorrect', 'empty');
        
        if (!userAnswer) {
            elem.classList.add('empty');
        } else if (correctAnswers.includes(userAnswer)) {
            elem.classList.add('correct');
            correct++;
        } else {
            elem.classList.add('incorrect');
        }
    });
    
    document.getElementById('game-results').innerHTML = 
        `您答對了 <strong>${correct}</strong> 題，總共 ${total} 題。正確率: ${(correct/total*100).toFixed(1)}%`;
}

function resetGame() {
    state.gameState.userAnswers = {};
    
    // 恢復所有選項
    document.querySelectorAll('.play-draggable').forEach(elem => {
        elem.classList.remove('hidden');
    });
    
    // 清空所有拖放區域
    document.querySelectorAll('.game-dropzone').forEach(elem => {
        elem.classList.remove('correct', 'incorrect', 'empty');
        const dz = state.dropzones.find(d => 'game-' + d.id === elem.id);
        if (dz) {
            elem.textContent = `(${dz.number}) 拖放到此`;
        }
    });
    
    document.getElementById('game-results').innerHTML = '';
}

function toggleInstantCheck() {
    state.gameState.instantCheck = !state.gameState.instantCheck;
    const btn = document.getElementById('toggle-instant-btn');
    
    if (state.gameState.instantCheck) {
        btn.textContent = '⚡ 即時模式: 開啟';
        btn.style.background = '#4CAF50';
        
        // 檢查所有已填答案
        document.querySelectorAll('.game-dropzone').forEach(elem => {
            if (state.gameState.userAnswers[elem.getAttribute('data-dropzone-id')]) {
                checkSingleAnswer(elem);
            }
        });
    } else {
        btn.textContent = '⚡ 即時模式: 關閉';
        btn.style.background = '#6c757d';
        
        // 清除所有顏色標記
        document.querySelectorAll('.game-dropzone').forEach(elem => {
            elem.classList.remove('correct', 'incorrect');
        });
    }
}

// ========== 配置保存/導出/導入 ==========
function saveToLocalStorage() {
    const config = {
        imageData: state.imageData,
        imageWidth: state.imageWidth,
        imageHeight: state.imageHeight,
        options: state.options,
        dropzones: state.dropzones
    };
    
    localStorage.setItem('puzzleConfig', JSON.stringify(config));
    alert('配置已保存到瀏覽器本地存儲！');
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('puzzleConfig');
    if (saved) {
        try {
            const config = JSON.parse(saved);
            state.imageData = config.imageData;
            state.imageWidth = config.imageWidth || 800;
            state.imageHeight = config.imageHeight || 600;
            state.options = config.options || [];
            state.dropzones = config.dropzones || [];
            
            // 兼容舊格式：將字符串答案轉換為數組
            state.dropzones = state.dropzones.map(dz => ({
                ...dz,
                answer: Array.isArray(dz.answer) 
                    ? dz.answer 
                    : (dz.answer ? [dz.answer] : [])
            }));
            
            // 更新輸入框
            document.getElementById('image-width').value = state.imageWidth;
            document.getElementById('image-height').value = state.imageHeight;
            
            renderEditCanvas();
            renderOptionsList();
            renderDropzoneList();
            renderPlayMode();
        } catch (e) {
            console.error('加載配置失敗:', e);
        }
    }
}

function exportConfig() {
    const config = {
        imageData: state.imageData,
        imageWidth: state.imageWidth,
        imageHeight: state.imageHeight,
        options: state.options,
        dropzones: state.dropzones
    };
    
    const dataStr = JSON.stringify(config, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    
    const link = document.createElement('a');
    link.href = URL.createObjectURL(dataBlob);
    link.download = 'puzzle-config-' + Date.now() + '.json';
    link.click();
    
    alert('配置已導出為 JSON 文件！');
}

function importConfig(e) {
    const file = e.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
        try {
            const config = JSON.parse(event.target.result);
            
            state.imageData = config.imageData;
            state.imageWidth = config.imageWidth || 800;
            state.imageHeight = config.imageHeight || 600;
            state.options = config.options || [];
            state.dropzones = config.dropzones || [];
            
            // 兼容舊格式：將字符串答案轉換為數組
            state.dropzones = state.dropzones.map(dz => ({
                ...dz,
                answer: Array.isArray(dz.answer) 
                    ? dz.answer 
                    : (dz.answer ? [dz.answer] : [])
            }));
            
            // 更新輸入框
            document.getElementById('image-width').value = state.imageWidth;
            document.getElementById('image-height').value = state.imageHeight;
            
            renderEditCanvas();
            renderOptionsList();
            renderDropzoneList();
            renderPlayMode();
            
            alert('配置導入成功！');
        } catch (error) {
            alert('導入失敗：文件格式錯誤！');
            console.error(error);
        }
    };
    reader.readAsText(file);
    
    // 重置文件輸入
    e.target.value = '';
}

// ========== 系統管理 ==========
function resetAllConfig() {
    const confirmed = confirm(
        '⚠️ 確定要重置所有配置嗎？\n\n' +
        '這將清空：\n' +
        '• 當前上傳的圖片\n' +
        '• 所有選項\n' +
        '• 所有拖放區域\n\n' +
        '此操作不可恢復！\n' +
        '（不會影響已保存到本地存儲的配置）'
    );
    
    if (!confirmed) return;
    
    // 清空所有狀態
    state.imageData = null;
    state.imageWidth = 800;
    state.imageHeight = 600;
    state.options = [];
    state.dropzones = [];
    state.gameState.userAnswers = {};
    state.gameState.instantCheck = false;
    
    // 重置輸入框
    document.getElementById('image-width').value = 800;
    document.getElementById('image-height').value = 600;
    document.getElementById('image-upload').value = '';
    document.getElementById('option-label').value = '';
    document.getElementById('option-text').value = '';
    
    // 重新渲染
    renderEditCanvas();
    renderOptionsList();
    renderDropzoneList();
    renderPlayMode();
    
    alert('✅ 所有配置已重置！');
}

function clearLocalStorage() {
    const confirmed = confirm(
        '⚠️ 確定要清除本地存儲嗎？\n\n' +
        '這將刪除：\n' +
        '• 瀏覽器中保存的配置\n' +
        '• 下次打開不會自動加載配置\n\n' +
        '此操作不可恢復！\n' +
        '（不會影響當前編輯器中的內容）\n\n' +
        '建議先導出 JSON 備份！'
    );
    
    if (!confirmed) return;
    
    // 二次確認
    const doubleConfirmed = confirm(
        '🚨 最後確認！\n\n' +
        '真的要清除本地存儲嗎？\n' +
        '已保存的配置將永久刪除！'
    );
    
    if (!doubleConfirmed) return;
    
    try {
        localStorage.removeItem('puzzleConfig');
        alert('✅ 本地存儲已清除！\n\n當前編輯器中的內容未受影響。\n如需保存，請點擊「保存配置」或「導出JSON」。');
    } catch (error) {
        alert('❌ 清除失敗：' + error.message);
        console.error(error);
    }
}

