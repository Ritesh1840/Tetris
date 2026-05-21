const canvas = document.getElementById('tetris');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-piece');
const nextCtx = nextCanvas.getContext('2d');

// Game Constants
const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30; // 30px per block
const NEXT_BLOCK_SIZE = 25; // slightly smaller for preview

ctx.scale(BLOCK_SIZE, BLOCK_SIZE);

// Tetromino Colors
const COLORS = [
    null,
    '#06b6d4', // I - Cyan
    '#3b82f6', // J - Blue
    '#f97316', // L - Orange
    '#eab308', // O - Yellow
    '#22c55e', // S - Green
    '#a855f7', // T - Purple
    '#ef4444'  // Z - Red
];

// Tetromino Shapes
const SHAPES = [
    [],
    [[0,0,0,0], [1,1,1,1], [0,0,0,0], [0,0,0,0]], // I
    [[2,0,0], [2,2,2], [0,0,0]],                   // J
    [[0,0,3], [3,3,3], [0,0,0]],                   // L
    [[4,4], [4,4]],                                // O
    [[0,5,5], [5,5,0], [0,0,0]],                   // S
    [[0,6,0], [6,6,6], [0,0,0]],                   // T
    [[7,7,0], [0,7,7], [0,0,0]]                    // Z
];

// Game State Variables
let board = [];
let score = 0;
let level = 1;
let lines = 0;
let dropCounter = 0;
let dropInterval = 1000;
let lastTime = 0;
let animationId;
let isPaused = false;
let isGameOver = false;

let player = {
    pos: {x: 0, y: 0},
    matrix: null
};

let nextPieceMatrix = null;

// UI Elements
const scoreEl = document.getElementById('score');
const levelEl = document.getElementById('level');
const linesEl = document.getElementById('lines');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayDesc = document.getElementById('overlay-desc');
const startBtn = document.getElementById('start-btn');
const pauseBtn = document.getElementById('pause-btn');
const restartBtn = document.getElementById('restart-btn');

// --- Initialization & Matrices --- //

function createMatrix(w, h) {
    const matrix = [];
    while (h--) {
        matrix.push(new Array(w).fill(0));
    }
    return matrix;
}

function getRandomPiece() {
    const pieces = '1234567';
    const type = pieces[Math.floor(Math.random() * pieces.length)];
    return SHAPES[type];
}

function resetPlayer() {
    if (!nextPieceMatrix) {
        nextPieceMatrix = getRandomPiece();
    }
    player.matrix = nextPieceMatrix;
    nextPieceMatrix = getRandomPiece();
    
    player.pos.y = 0;
    player.pos.x = (Math.floor(COLS / 2)) - (Math.floor(player.matrix[0].length / 2));

    if (collide(board, player)) {
        gameOver();
    }
    drawNextPiece();
}

// --- Game Logic --- //

function collide(board, player) {
    const [m, o] = [player.matrix, player.pos];
    for (let y = 0; y < m.length; ++y) {
        for (let x = 0; x < m[y].length; ++x) {
            if (m[y][x] !== 0 &&
               (board[y + o.y] && board[y + o.y][x + o.x]) !== 0) {
                return true;
            }
        }
    }
    return false;
}

function merge(board, player) {
    player.matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                board[y + player.pos.y][x + player.pos.x] = value;
            }
        });
    });
}

function rotate(matrix, dir) {
    // Transpose
    for (let y = 0; y < matrix.length; ++y) {
        for (let x = 0; x < y; ++x) {
            [matrix[x][y], matrix[y][x]] = [matrix[y][x], matrix[x][y]];
        }
    }
    // Reverse columns
    if (dir > 0) {
        matrix.forEach(row => row.reverse());
    } else {
        matrix.reverse();
    }
}

function playerRotate(dir) {
    const pos = player.pos.x;
    let offset = 1;
    rotate(player.matrix, dir);
    
    // Wall kick simple implementation
    while (collide(board, player)) {
        player.pos.x += offset;
        offset = -(offset + (offset > 0 ? 1 : -1));
        if (offset > player.matrix[0].length) {
            rotate(player.matrix, -dir); // Undo rotation if it doesn't fit
            player.pos.x = pos;
            return;
        }
    }
}

function playerMove(offset) {
    player.pos.x += offset;
    if (collide(board, player)) {
        player.pos.x -= offset;
    }
}

function playerDrop() {
    player.pos.y++;
    if (collide(board, player)) {
        player.pos.y--;
        merge(board, player);
        resetPlayer();
        clearLines();
    }
    dropCounter = 0;
}

function playerHardDrop() {
    while (!collide(board, player)) {
        player.pos.y++;
    }
    player.pos.y--;
    merge(board, player);
    resetPlayer();
    clearLines();
    dropCounter = 0;
}

function clearLines() {
    let linesCleared = 0;
    outer: for (let y = board.length - 1; y >= 0; --y) {
        for (let x = 0; x < board[y].length; ++x) {
            if (board[y][x] === 0) {
                continue outer;
            }
        }
        const row = board.splice(y, 1)[0].fill(0);
        board.unshift(row);
        ++y;
        linesCleared++;
    }

    if (linesCleared > 0) {
        // Original Nintendo Scoring System
        const lineScores = [0, 40, 100, 300, 1200];
        score += lineScores[linesCleared] * level;
        lines += linesCleared;
        
        // Level up every 10 lines
        level = Math.floor(lines / 10) + 1;
        
        // Increase speed
        dropInterval = Math.max(100, 1000 - (level - 1) * 100);
        
        updateStats();
    }
}

function updateStats() {
    scoreEl.innerText = score;
    levelEl.innerText = level;
    linesEl.innerText = lines;
}

// --- Drawing / Rendering --- //

function drawBlock(ctx, x, y, colorId, size = 1) {
    const color = COLORS[colorId];
    
    // Base Color
    ctx.fillStyle = color;
    ctx.fillRect(x, y, size, size);
    
    // Create a 3D glass sheen overlay
    const gradient = ctx.createLinearGradient(x, y, x, y + size);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 0.4)'); // Top highlight
    gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.1)');
    gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0.5)'); // Bottom shadow
    
    ctx.fillStyle = gradient;
    ctx.fillRect(x, y, size, size);
    
    // Sharp neon inner border
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.strokeRect(x + 0.05, y + 0.05, size - 0.1, size - 0.1);
    
    // Dark outer border to separate blocks
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.strokeRect(x, y, size, size);
}

function drawMatrix(matrix, offset, targetCtx = ctx) {
    matrix.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value !== 0) {
                drawBlock(targetCtx, x + offset.x, y + offset.y, value);
            }
        });
    });
}

function drawNextPiece() {
    nextCtx.fillStyle = '#000';
    nextCtx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);
    
    if (!nextPieceMatrix) return;
    
    // Center the preview piece
    const width = nextPieceMatrix[0].length * NEXT_BLOCK_SIZE;
    const height = nextPieceMatrix.length * NEXT_BLOCK_SIZE;
    
    const xOffset = (nextCanvas.width - width) / 2;
    const yOffset = (nextCanvas.height - height) / 2;

    nextCtx.save();
    nextCtx.translate(xOffset, yOffset);
    nextCtx.scale(NEXT_BLOCK_SIZE, NEXT_BLOCK_SIZE);
    
    drawMatrix(nextPieceMatrix, {x: 0, y: 0}, nextCtx);
    
    nextCtx.restore();
}

function drawGrid() {
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    for (let i = 0; i <= COLS; i++) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i, ROWS);
        ctx.stroke();
    }
    for (let i = 0; i <= ROWS; i++) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(COLS, i);
        ctx.stroke();
    }
}

function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    drawGrid();
    drawMatrix(board, {x: 0, y: 0});
    drawMatrix(player.matrix, player.pos);
}

// --- Main Game Loop --- //

function update(time = 0) {
    if (isPaused || isGameOver) return;

    const deltaTime = time - lastTime;
    lastTime = time;
    dropCounter += deltaTime;

    if (dropCounter > dropInterval) {
        playerDrop();
    }

    draw();
    animationId = requestAnimationFrame(update);
}

// --- Controls & State Management --- //

function startGame() {
    board = createMatrix(COLS, ROWS);
    score = 0;
    level = 1;
    lines = 0;
    dropInterval = 1000;
    isGameOver = false;
    isPaused = false;
    nextPieceMatrix = null;
    
    updateStats();
    resetPlayer();
    
    overlay.classList.remove('active');
    pauseBtn.disabled = false;
    restartBtn.disabled = false;
    pauseBtn.innerText = 'Pause';
    
    lastTime = performance.now();
    update();
}

function togglePause() {
    if (isGameOver) return;
    
    isPaused = !isPaused;
    if (isPaused) {
        cancelAnimationFrame(animationId);
        showOverlay('PAUSED', 'Press Resume to continue.');
        startBtn.innerText = 'Resume';
        pauseBtn.innerText = 'Resume';
    } else {
        overlay.classList.remove('active');
        pauseBtn.innerText = 'Pause';
        lastTime = performance.now();
        update();
    }
}

function gameOver() {
    isGameOver = true;
    cancelAnimationFrame(animationId);
    showOverlay('GAME OVER', `Final Score: ${score}`);
    startBtn.innerText = 'Play Again';
    pauseBtn.disabled = true;
}

function showOverlay(title, desc) {
    overlayTitle.innerText = title;
    overlayDesc.innerHTML = desc;
    overlay.classList.add('active');
}

// --- Event Listeners --- //

// Keyboard Controls
document.addEventListener('keydown', event => {
    if (isGameOver) return;
    
    // Prevent scrolling for game keys
    if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].indexOf(event.key) > -1) {
        event.preventDefault();
    }

    if (event.key === 'p' || event.key === 'P') {
        togglePause();
        return;
    }

    if (isPaused) return;

    switch (event.key) {
        case 'ArrowLeft':
            playerMove(-1);
            break;
        case 'ArrowRight':
            playerMove(1);
            break;
        case 'ArrowDown':
            playerDrop();
            break;
        case 'ArrowUp':
            playerRotate(1);
            break;
        case ' ': // Spacebar
            playerHardDrop();
            break;
    }
    draw(); // force immediate draw for snappy feedback
});

// UI Buttons
startBtn.addEventListener('click', () => {
    if (isPaused && !isGameOver) {
        togglePause();
    } else {
        startGame();
    }
});
pauseBtn.addEventListener('click', togglePause);
restartBtn.addEventListener('click', startGame);

// Mobile On-Screen Controls
document.getElementById('btn-left').addEventListener('click', () => { if(!isPaused) { playerMove(-1); draw(); } });
document.getElementById('btn-right').addEventListener('click', () => { if(!isPaused) { playerMove(1); draw(); } });
document.getElementById('btn-down').addEventListener('click', () => { if(!isPaused) { playerDrop(); draw(); } });
document.getElementById('btn-rotate').addEventListener('click', () => { if(!isPaused) { playerRotate(1); draw(); } });
document.getElementById('btn-drop').addEventListener('click', () => { if(!isPaused) { playerHardDrop(); draw(); } });

// Initial render to draw empty board before starting
board = createMatrix(COLS, ROWS);
draw();
