/*
 * ui.js
 * p5.js 實例模式 HUD、提示、太陽資訊、四地點 4×4 題庫、滑鼠／鍵盤作答，
 * 以及答題狀態管理。three.js 場景透過 initUI 傳入的資料介面使用，不循環 import。
 */
let p5Instance;
let activeQuiz = null;
let sceneAccess = null;
let movementLockHandler = () => {};
let stampCompleteHandler = () => {};
const QUIZ_REOPEN_DELAY_MS = 1400;
export const questionBanks = {
  park: [
    { prompt: "植物的根最主要的功能是什麼？", choices: ["吸收水分和礦物質", "製造陽光", "讓土壤變硬", "發出聲音"], answer: 0 },
    { prompt: "下列哪一種土壤通常最適合多數植物生長？", choices: ["完全沒有空氣的土壤", "含有腐植質且排水良好的土壤", "全是塑膠的土壤", "永遠泡在水中的土壤"], answer: 1 },
    { prompt: "植物進行光合作用時，主要利用哪一種能量？", choices: ["月光能量", "風的能量", "陽光能量", "聲音能量"], answer: 2 },
    { prompt: "把落葉分解成養分，對土壤有幫助的生物常見的是什麼？", choices: ["蚯蚓和微生物", "玻璃珠", "橡皮擦", "金屬螺絲"], answer: 0 }
  ],
  market: [
    { prompt: "一本筆記本 35 元，買 2 本要付多少元？", choices: ["50 元", "60 元", "70 元", "75 元"], answer: 2 },
    { prompt: "原價 80 元的帽子打八折，折扣後是多少元？", choices: ["64 元", "68 元", "72 元", "76 元"], answer: 0 },
    { prompt: "小安付 200 元買 128 元的商品，應找回多少元？", choices: ["62 元", "72 元", "82 元", "92 元"], answer: 1 },
    { prompt: "一盒彩筆有 12 枝，每枝 6 元，買一盒共要多少元？", choices: ["60 元", "66 元", "72 元", "78 元"], answer: 2 }
  ],
  school: [
    { prompt: "下列哪一句的主詞是「小鳥」？", choices: ["小鳥在樹上唱歌。", "我們喜歡海邊。", "海邊的孩子很開心。", "我把風景畫下來。"], answer: 0 },
    { prompt: "「不但……而且……」最適合用來表示什麼關係？", choices: ["轉折", "遞進", "假設", "選擇"], answer: 1 },
    { prompt: "下列哪一個詞語最適合形容做事很有耐心？", choices: ["半途而廢", "井然有序", "持之以恆", "狼吞虎嚥"], answer: 2 },
    { prompt: "「海風吹過，浪花在陽光下閃耀。」這句話主要描寫什麼？", choices: ["海邊的景色", "市場的價格", "學校的課程", "植物的根部"], answer: 0 }
  ],
  harbor: [
    { prompt: "空氣有重量嗎？", choices: ["有，空氣也是物質", "沒有，空氣什麼都不是", "只有晚上才有", "只有在水裡才有"], answer: 0 },
    { prompt: "風吹動旗子，表示空氣正在怎麼樣？", choices: ["凝固", "流動", "消失", "變成土壤"], answer: 1 },
    { prompt: "晴朗白天時，靠近地面的空氣受熱上升，較冷的空氣會怎麼樣？", choices: ["下降補位", "立刻消失", "變成岩石", "停止流動"], answer: 0 },
    { prompt: "氣象預報中的降雨機率，主要是在說什麼？", choices: ["雨滴的顏色", "某地某時段下雨的可能性", "雲的重量", "風的音量"], answer: 1 }
  ]
};


export function openQuiz(marker) {
  marker.quizOpen = true;
  activeQuiz = { marker, questionIndex: 0, answered: false, selectedIndex: -1, feedback: "" };
  sceneAccess?.clearTarget();
  movementLockHandler(true);
}

function closeQuiz() {
  if (!activeQuiz) return;
  const marker = activeQuiz.marker;
  marker.quizOpen = false;
  marker.quizCooldownUntil = performance.now() + QUIZ_REOPEN_DELAY_MS;
  marker.waitForExit = true;
  activeQuiz = null;
  sceneAccess?.clearTarget();
  movementLockHandler(false);
}

function answerQuiz(choiceIndex) {
  if (!activeQuiz || activeQuiz.answered) return;
  const question = questionBanks[activeQuiz.marker.spot.id][activeQuiz.questionIndex];
  activeQuiz.selectedIndex = choiceIndex;
  activeQuiz.answered = true;
  activeQuiz.feedback = choiceIndex === question.answer ? "答對了！做得很好。" : "答錯了，可以再試一次，或繼續下一題。";
}

function retryQuizQuestion() {
  if (!activeQuiz) return;
  activeQuiz.answered = false;
  activeQuiz.selectedIndex = -1;
  activeQuiz.feedback = "";
}

function nextQuizQuestion() {
  if (!activeQuiz || !activeQuiz.answered) return;
  const marker = activeQuiz.marker;
  if (activeQuiz.questionIndex >= questionBanks[marker.spot.id].length - 1) {
    marker.collected = true;
    activeQuiz.completed = true;
    stampCompleteHandler(marker);
    activeQuiz.feedback = `${marker.spot.name}已完成 4 題，成功集章！`;
    return;
  }
  activeQuiz.questionIndex += 1;
  activeQuiz.answered = false;
  activeQuiz.selectedIndex = -1;
  activeQuiz.feedback = "";
}

function getQuizLayout(p) {
  const width = Math.min(720, p.width - 28);
  const x = (p.width - width) / 2;
  const y = Math.max(16, (p.height - 570) / 2);
  const optionW = width - 44;
  return { x, y, width, optionW, optionX: x + 22 };
}

function getQuizOptionAt(p, mouseX, mouseY) {
  if (!activeQuiz || activeQuiz.completed) return -1;
  const layout = getQuizLayout(p);
  const optionTop = layout.y + 238;
  for (let i = 0; i < 4; i += 1) {
    const oy = optionTop + i * 54;
    if (mouseX >= layout.optionX && mouseX <= layout.optionX + layout.optionW && mouseY >= oy && mouseY <= oy + 43) return i;
  }
  return -1;
}

function handleQuizClick(p, mouseX, mouseY) {
  if (!activeQuiz) return false;
  const layout = getQuizLayout(p);
  if (mouseX >= layout.x + layout.width - 112 && mouseX <= layout.x + layout.width - 22 && mouseY >= layout.y + 14 && mouseY <= layout.y + 52) {
    closeQuiz();
    return true;
  }
  if (activeQuiz.completed) {
    if (mouseX >= layout.x + layout.width - 154 && mouseX <= layout.x + layout.width - 22 && mouseY >= layout.y + 500 && mouseY <= layout.y + 548) closeQuiz();
    return true;
  }
  if (!activeQuiz.answered) {
    const optionIndex = getQuizOptionAt(p, mouseX, mouseY);
    if (optionIndex >= 0) {
      answerQuiz(optionIndex);
    } else if (mouseX >= layout.x + layout.width - 154 && mouseX <= layout.x + layout.width - 22 && mouseY >= layout.y + 500 && mouseY <= layout.y + 548) {
      closeQuiz();
    }
    return true;
  }
  if (mouseX >= layout.x + 22 && mouseX <= layout.x + 166 && mouseY >= layout.y + 500 && mouseY <= layout.y + 548) {
    if (activeQuiz.selectedIndex !== questionBanks[activeQuiz.marker.spot.id][activeQuiz.questionIndex].answer) retryQuizQuestion();
    return true;
  }
  if (mouseX >= layout.x + layout.width - 176 && mouseX <= layout.x + layout.width - 22 && mouseY >= layout.y + 500 && mouseY <= layout.y + 548) {
    nextQuizQuestion();
    return true;
  }
  return true;
}


function drawHud(p, now) {
  const state = sceneAccess?.getState();
  if (!state) return;
  const { stampMarkers, player, targetPoint } = state;
  p.clear();
  const collected = stampMarkers.filter((marker) => marker.collected).length;
  const margin = Math.max(16, Math.min(30, p.width * 0.03));
  const panelW = Math.min(330, p.width - margin * 2);
  const panelH = 164;
  p.noStroke();
  p.fill(255, 250, 240, 232);
  p.rect(margin, margin, panelW, panelH, 18);
  p.fill(39, 53, 74);
  p.textAlign(p.LEFT, p.TOP);
  p.textStyle(p.BOLD);
  p.textSize(20);
  p.text("🏝️ 島嶼小鎮漫遊", margin + 18, margin + 16);
  p.textStyle(p.NORMAL);
  p.textSize(13);
  p.fill(75, 92, 111);
  p.text("p5.js HUD × three.js 低多邊形小鎮", margin + 18, margin + 47);
  p.fill(239, 118, 85);
  p.rect(margin + 18, margin + 73, 112, 31, 15);
  p.fill(255);
  p.textAlign(p.CENTER, p.CENTER);
  p.textSize(14);
  p.text(`集章 ${collected} / ${stampMarkers.length}`, margin + 74, margin + 88);
  p.textAlign(p.LEFT, p.TOP);
  p.fill(39, 53, 74);
  p.textSize(12);
  p.text("WASD／方向鍵移動　｜　點擊地面自動前往", margin + 18, margin + 116);
  p.text("滾輪縮放　｜　走近集章點開啟四題挑戰", margin + 18, margin + 134);

  const sunPanelW = 194;
  p.fill(255, 250, 240, 226);
  p.rect(p.width - margin - sunPanelW, margin, sunPanelW, 70, 16);
  p.fill(39, 53, 74);
  p.textAlign(p.LEFT, p.TOP);
  p.textSize(12);
  p.text(`☀ 太陽時間 ${state.getSunTimeLabel(now)}`, p.width - margin - sunPanelW + 14, margin + 13);
  p.fill(222, 104, 61);
  p.text(state.getSunStatus(now), p.width - margin - sunPanelW + 14, margin + 38);
  p.fill(255, 175, 84);
  p.ellipse(p.width - margin - 18, margin + 35, 12, 12);

  const positionText = `位置：${player.group.position.x.toFixed(1)}, ${player.group.position.z.toFixed(1)}`;
  const statusText = player.speed > 0 ? "移動中 🚶" : targetPoint ? "前往目的地…" : "探索中 🌴";
  p.textAlign(p.RIGHT, p.TOP);
  p.fill(255, 250, 240, 225);
  p.rect(p.width - margin - 210, p.height - margin - 62, 210, 62, 16);
  p.fill(39, 53, 74);
  p.textSize(13);
  p.text(positionText, p.width - margin - 16, p.height - margin - 48);
  p.fill(78, 155, 143);
  p.text(statusText, p.width - margin - 16, p.height - margin - 27);

  // 把 3D 集章點投影成 p5.js 2D 標籤。
  p.textAlign(p.CENTER, p.CENTER);
  stampMarkers.forEach((marker) => {
    const projected = state.projectWorldToScreen(marker.spot.x, 3.25, marker.spot.z, p.width, p.height);
    const sx = projected.x;
    const sy = projected.y;
    if (projected.depth < -1 || projected.depth > 1 || sx < -100 || sx > p.width + 100 || sy < -80 || sy > p.height + 80) return;
    const labelW = 112;
    p.fill(marker.collected ? 94 : 255, marker.collected ? 173 : 250, marker.collected ? 111 : 240, 232);
    p.stroke(255, 255, 255, 190);
    p.strokeWeight(2);
    p.rect(sx - labelW / 2, sy - 17, labelW, 31, 12);
    p.noStroke();
    p.fill(marker.collected ? 255 : 39, marker.collected ? 255 : 53, marker.collected ? 255 : 74);
    p.textSize(12);
    p.text(`${marker.spot.icon} ${marker.spot.name}${marker.collected ? " ✓" : ""}`, sx, sy - 1);
    p.stroke(marker.collected ? 94 : 255, marker.collected ? 173 : 240, marker.collected ? 111 : 240, 210);
    p.strokeWeight(2);
    p.line(sx, sy + 14, sx, sy + 31);
    p.noStroke();
  });

  if (targetPoint && !activeQuiz) {
    const projected = state.projectWorldToScreen(targetPoint.x, 1.6, targetPoint.z, p.width, p.height);
    const tx = projected.x;
    const ty = projected.y;
    p.noFill();
    p.stroke(255, 255, 255, 210);
    p.strokeWeight(3);
    p.ellipse(tx, ty, 22 + Math.sin(now * 0.01) * 3, 22 + Math.sin(now * 0.01) * 3);
    p.line(tx - 15, ty, tx - 7, ty);
    p.line(tx + 7, ty, tx + 15, ty);
    p.line(tx, ty - 15, tx, ty - 7);
    p.line(tx, ty + 7, tx, ty + 15);
  }

  if (activeQuiz) drawQuizOverlay(p);
}

function drawQuizOverlay(p) {
  const layout = getQuizLayout(p);
  const marker = activeQuiz.marker;
  const bank = questionBanks[marker.spot.id];
  const question = bank[activeQuiz.questionIndex];
  p.noStroke();
  p.fill(24, 39, 56, 118);
  p.rect(0, 0, p.width, p.height);
  p.fill(255, 251, 239, 248);
  p.rect(layout.x, layout.y, layout.width, 570, 24);
  p.fill(39, 53, 74);
  p.textAlign(p.LEFT, p.TOP);
  p.textStyle(p.BOLD);
  p.textSize(22);
  p.text(`📍 ${marker.spot.name}`, layout.x + 22, layout.y + 20);
  drawQuizButton(p, layout.x + layout.width - 112, layout.y + 14, 90, 38, "關閉", 104, 123, 135);
  p.textStyle(p.NORMAL);
  p.textSize(13);
  p.fill(92, 108, 122);
  if (activeQuiz.completed) {
    p.text("挑戰完成", layout.x + 22, layout.y + 57);
    p.textSize(24);
    p.fill(63, 143, 91);
    p.text("🎉 恭喜完成這個地點的 4 題！", layout.x + 22, layout.y + 148);
    p.textSize(15);
    p.fill(39, 53, 74);
    p.text("集章狀態已更新，可以關閉視窗繼續探索。", layout.x + 22, layout.y + 205);
    drawQuizButton(p, layout.x + layout.width - 154, layout.y + 500, 132, 48, "關閉", 63, 143, 91);
    return;
  }
  p.text(`第 ${activeQuiz.questionIndex + 1} / ${bank.length} 題　（可按鍵盤 1～4）`, layout.x + 22, layout.y + 57);
  p.fill(39, 53, 74);
  p.textSize(18);
  p.text(question.prompt, layout.x + 22, layout.y + 104, layout.width - 44, 76);

  question.choices.forEach((choice, index) => {
    const oy = layout.y + 238 + index * 54;
    let fillColor = [237, 242, 244];
    if (activeQuiz.answered && index === question.answer) fillColor = [190, 231, 194];
    if (activeQuiz.answered && index === activeQuiz.selectedIndex && index !== question.answer) fillColor = [250, 199, 190];
    p.fill(...fillColor);
    p.stroke(190, 204, 210);
    p.strokeWeight(1);
    p.rect(layout.optionX, oy, layout.optionW, 43, 12);
    p.noStroke();
    p.fill(39, 53, 74);
    p.textSize(15);
    p.text(`${index + 1}. ${choice}`, layout.optionX + 14, oy + 12);
  });

  if (activeQuiz.answered) {
    p.textSize(14);
    p.fill(activeQuiz.selectedIndex === question.answer ? 52 : 205, activeQuiz.selectedIndex === question.answer ? 137 : 80, activeQuiz.selectedIndex === question.answer ? 76 : 65);
    p.text(activeQuiz.feedback, layout.x + 22, layout.y + 463);
    if (activeQuiz.selectedIndex !== question.answer) drawQuizButton(p, layout.x + 22, layout.y + 500, 144, 48, "再試一次", 214, 117, 67);
    drawQuizButton(p, layout.x + layout.width - 176, layout.y + 500, 154, 48, activeQuiz.questionIndex === bank.length - 1 ? "完成並集章" : "繼續下一題", 63, 143, 91);
  } else {
    p.fill(92, 108, 122);
    p.textSize(13);
    p.text("請點選答案；答題時角色與左鍵點地移動會暫停。", layout.x + 22, layout.y + 463);
    drawQuizButton(p, layout.x + layout.width - 154, layout.y + 500, 132, 48, "關閉", 104, 123, 135);
  }
  p.fill(92, 108, 122);
  p.textSize(12);
  p.text("Esc：關閉題目視窗", layout.x + 22, layout.y + 555);
}

function drawQuizButton(p, x, y, width, height, label, r, g, b) {
  p.noStroke();
  p.fill(r, g, b);
  p.rect(x, y, width, height, 12);
  p.fill(255);
  p.textAlign(p.CENTER, p.CENTER);
  p.textSize(14);
  p.text(label, x + width / 2, y + height / 2);
  p.textAlign(p.LEFT, p.TOP);
}



let isRightDragging = false;
let rightDragLastX = 0;
let rightDragLastY = 0;


function createP5() {
  p5Instance = new window.p5((p) => {
    p.setup = () => {
      const canvas = p.createCanvas(window.innerWidth, window.innerHeight);
      canvas.parent(document.body);
      canvas.elt.classList.add("island-hud");
      canvas.elt.setAttribute("aria-label", "遊戲 HUD 與輸入畫布");
      canvas.elt.addEventListener("contextmenu", (event) => event.preventDefault());
      p.textFont("Noto Sans TC, Microsoft JhengHei, sans-serif");
      p.frameRate(60);
    };
    p.draw = () => drawHud(p, performance.now());
    p.mousePressed = () => {
      if (p.mouseButton === p.RIGHT) {
        rightDragState.active = true;
        rightDragState.x = p.mouseX;
        rightDragState.y = p.mouseY;
        return false;
      }
      if (p.mouseButton === p.LEFT && p.mouseX >= 0 && p.mouseX <= p.width && p.mouseY >= 0 && p.mouseY <= p.height) {
        if (activeQuiz) handleQuizClick(p, p.mouseX, p.mouseY);
        else sceneAccess?.setTargetFromScreen(p.mouseX, p.mouseY);
      }
      return false;
    };
    p.mouseDragged = () => {
      if (!rightDragState.active) return false;
      sceneAccess?.applyCameraDrag(p.mouseX - rightDragState.x, p.mouseY - rightDragState.y);
      rightDragState.x = p.mouseX;
      rightDragState.y = p.mouseY;
      return false;
    };
    p.mouseReleased = () => {
      rightDragState.active = false;
      return false;
    };
    p.mouseWheel = (event) => {
      sceneAccess?.zoomCamera(event.delta);
      return false;
    };
    p.keyPressed = () => {
      if (activeQuiz) {
        if (p.keyCode === 27) { closeQuiz(); return false; }
        if (!activeQuiz.answered && p.keyCode >= 49 && p.keyCode <= 52) { answerQuiz(p.keyCode - 49); return false; }
        if (p.keyCode === 13 && activeQuiz.answered) { nextQuizQuestion(); return false; }
        return false;
      }
      if ([32, 37, 38, 39, 40].includes(p.keyCode)) return false;
    };
    p.windowResized = () => {
      p.resizeCanvas(window.innerWidth, window.innerHeight, true);
      window.dispatchEvent(new Event("island-ui-resized"));
    };
  });
}

const rightDragState = { active: false, x: 0, y: 0 };

export function isQuizOpen() {
  return Boolean(activeQuiz);
}

export function getKeyDown(code) {
  return Boolean(p5Instance && p5Instance.keyIsDown(code));
}

export function initUI({ getState, setMovementLocked = () => {}, onStampCompleted = () => {} }) {
  sceneAccess = {
    getState,
    setTargetFromScreen: (x, y) => getState().setTargetFromScreen(x, y),
    clearTarget: () => getState().clearTarget(),
    applyCameraDrag: (dx, dy) => getState().applyCameraDrag(dx, dy),
    zoomCamera: (delta) => getState().zoomCamera(delta)
  };
  movementLockHandler = setMovementLocked;
  stampCompleteHandler = onStampCompleted;
  createP5();
}

window.addEventListener("keydown", (event) => {
  if (!activeQuiz) return;
  if (event.key === "Escape") {
    closeQuiz();
    event.preventDefault();
  } else if (!activeQuiz.answered && ["1", "2", "3", "4"].includes(event.key)) {
    answerQuiz(Number(event.key) - 1);
    event.preventDefault();
  }
});
window.addEventListener("mouseup", () => { rightDragState.active = false; });
