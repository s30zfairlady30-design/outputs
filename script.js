// 見た目のための登場アニメーションです。
window.requestAnimationFrame(() => {
  document.body.classList.add("is-ready");
});

// PWAとしてインストールした時に、オフラインでも開けるようにします。
// file://で直接開いている時はservice workerが使えないので、安全に何もしません。
if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js");
  });
}

// localStorageに保存するときの名前です。
// 「今やること」と「あとでやること」を別々に保存します。
const STORAGE_KEY = "imaTasks";
const LATER_STORAGE_KEY = "imaLaterTasks";
const COMPLETED_STORAGE_KEY = "imaCompletedTasks";
const MAX_TASK_COUNT = 6;
const AUTO_DELETE_DAYS = 7;

const addButton = document.querySelector(".add-button");
const laterAddButton = document.querySelector(".later-add-button");
const modal = document.querySelector("#task-modal");
const backdrop = document.querySelector(".modal-backdrop");
const closeButtons = document.querySelectorAll("[data-modal-close]");

const taskGrid = document.querySelector(".task-grid");
const taskCount = document.querySelector(".task-count");
const laterSection = document.querySelector(".later-section");
const laterCount = document.querySelector(".later-count");
const laterOpenButton = document.querySelector(".later-open");
const laterPage = document.querySelector(".later-page");
const laterBackButton = document.querySelector(".later-back");
const laterPageList = document.querySelector(".later-page-list");
const toastMessage = document.querySelector(".toast-message");
const trashOpenButton = document.querySelector(".trash-open");
const trashSheet = document.querySelector("#trash-sheet");
const trashCloseButton = document.querySelector(".trash-close");
const trashList = document.querySelector(".trash-list");
const completeConfirm = document.querySelector("#complete-confirm");
const completeCancelButton = document.querySelector(".complete-cancel");
const completeYesButton = document.querySelector(".complete-yes");
const laterMenuSheet = document.querySelector(".later-menu-sheet");
const laterMenuMoveButton = document.querySelector(".later-menu-move");
const laterMenuEditButton = document.querySelector(".later-menu-edit");
const laterMenuDeleteButton = document.querySelector(".later-menu-delete");
const laterMenuCancelButton = document.querySelector(".later-menu-cancel");

const taskForm = document.querySelector(".task-form");
const emojiInput = document.querySelector(".emoji-input");
const titleInput = document.querySelector(".title-input");
const memoInput = document.querySelector(".memo-input");
const submitButton = document.querySelector(".modal-submit");

const detailSheet = document.querySelector("#detail-sheet");
const detailCloseButton = document.querySelector("[data-detail-close]");
const detailIcon = document.querySelector(".detail-icon");
const detailTitle = document.querySelector("#detail-sheet-title");
const detailText = document.querySelector(".detail-text");
const detailDeadline = document.querySelector(".detail-deadline");
const detailMemo = document.querySelector(".detail-memo");
const detailList = document.querySelector(".detail-list");
const detailViewActions = document.querySelector(".detail-view-actions");
const detailEditButton = document.querySelector(".detail-edit");
const detailEditForm = document.querySelector(".detail-edit-form");
const detailCancelButton = document.querySelector(".detail-cancel");
const editEmojiInput = document.querySelector(".edit-emoji-input");
const editTitleInput = document.querySelector(".edit-title-input");
const editDetailInput = document.querySelector(".edit-detail-input");
const editDeadlineInput = document.querySelector(".edit-deadline-input");
const editMemoInput = document.querySelector(".edit-memo-input");

const cardColors = [
  "card-coral",
  "card-blue",
  "card-green",
  "card-purple",
  "card-yellow",
  "card-pink",
];

// 長押しと判定するまでの時間です。
// 600ミリ秒なので、約0.6秒押し続けるとカードが持ち上がります。
const LONG_PRESS_TIME = 600;
const DRAG_MOVE_THRESHOLD = 8;

let longPressTimer;
let selectedCard;
let laterTasks = [];
let completedTasks = [];
let completeTargetCard;
let toastTimer;
let suppressNextClick = false;
let currentPage = "home";
let addTarget = "now";
let selectedLaterIndex = null;
let laterDragState = null;

// ドラッグ中だけ使う情報をまとめておく箱です。
let dragState = null;

const getCardColor = (card) => {
  return cardColors.find((color) => card.classList.contains(color)) || "card-coral";
};

// 1枚のカードから、保存・詳細表示・編集・移動に使う情報を取り出します。
const getTaskFromCard = (card) => {
  const memo = card.querySelector("p").textContent;

  return {
    emoji: card.querySelector(".task-emoji").textContent,
    title: card.querySelector("h3").textContent,
    detail: card.dataset.detail || memo || "今やること",
    deadline: card.dataset.deadline || "未設定",
    memo: card.dataset.memo || memo || "メモはありません",
    color: getCardColor(card),
  };
};

const getVisibleTasks = () => {
  return [...taskGrid.querySelectorAll(".task-card")].map(getTaskFromCard);
};

// 完了から7日以上経ったタスクを、ゴミ箱から自動で完全削除します。
const removeExpiredCompletedTasks = () => {
  const limitTime = Date.now() - AUTO_DELETE_DAYS * 24 * 60 * 60 * 1000;

  completedTasks = completedTasks.filter((task) => {
    return new Date(task.completedAt).getTime() > limitTime;
  });
};

const saveTasks = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(getVisibleTasks()));
  localStorage.setItem(LATER_STORAGE_KEY, JSON.stringify(laterTasks));
  localStorage.setItem(COMPLETED_STORAGE_KEY, JSON.stringify(completedTasks));
};

const loadTasks = () => {
  const savedTasks = localStorage.getItem(STORAGE_KEY);
  const savedLaterTasks = localStorage.getItem(LATER_STORAGE_KEY);
  const savedCompletedTasks = localStorage.getItem(COMPLETED_STORAGE_KEY);

  if (savedLaterTasks) {
    try {
      const parsedLaterTasks = JSON.parse(savedLaterTasks);
      laterTasks = Array.isArray(parsedLaterTasks) ? parsedLaterTasks : [];
    } catch {
      laterTasks = [];
      localStorage.removeItem(LATER_STORAGE_KEY);
    }
  }

  if (savedCompletedTasks) {
    try {
      const parsedCompletedTasks = JSON.parse(savedCompletedTasks);
      completedTasks = Array.isArray(parsedCompletedTasks) ? parsedCompletedTasks : [];
      removeExpiredCompletedTasks();
    } catch {
      completedTasks = [];
      localStorage.removeItem(COMPLETED_STORAGE_KEY);
    }
  }

  if (!savedTasks) {
    saveTasks();
    return;
  }

  try {
    const tasks = JSON.parse(savedTasks);

    if (!Array.isArray(tasks)) {
      return;
    }

    taskGrid.innerHTML = "";

    tasks.slice(0, MAX_TASK_COUNT).forEach((task) => {
      taskGrid.append(createTaskCard(task));
    });
  } catch {
    localStorage.removeItem(STORAGE_KEY);
  }

  saveTasks();
};

const updateSubmitButton = () => {
  submitButton.disabled = titleInput.value.trim() === "";
};

const updateTaskCount = () => {
  taskCount.textContent = taskGrid.querySelectorAll(".task-card").length;
  laterCount.textContent = laterTasks.length;
};

const getNowTaskCount = () => {
  return taskGrid.querySelectorAll(".task-card").length;
};

const resetForm = () => {
  taskForm.reset();
  emojiInput.value = "✨";
  updateSubmitButton();
};

const renderLaterPageList = () => {
  laterPageList.innerHTML = "";

  if (laterTasks.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "later-page-empty";
    emptyMessage.textContent = "あとでやることはありません";
    laterPageList.append(emptyMessage);
    return;
  }

  laterTasks.forEach((task, index) => {
    const item = document.createElement("article");
    item.className = "later-task-item";
    item.dataset.index = index;

    const icon = document.createElement("div");
    icon.className = "later-task-icon";
    icon.textContent = task.emoji || "✨";

    const copy = document.createElement("div");
    copy.className = "later-task-copy";

    const title = document.createElement("h3");
    title.textContent = task.title;

    const memo = document.createElement("p");
    memo.textContent = task.memo || task.detail || "メモはありません";

    const deadline = document.createElement("div");
    deadline.className = "later-task-deadline";
    deadline.textContent = task.deadline || "未設定";

    copy.append(title, memo);
    item.append(icon, copy, deadline);
    laterPageList.append(item);
  });
};

const openLaterPage = () => {
  currentPage = "later";
  renderLaterPageList();
  laterPage.hidden = false;
  document.querySelector(".app-shell").classList.add("is-page-behind");

  window.requestAnimationFrame(() => {
    laterPage.classList.add("is-open");
  });
};

const closeLaterPage = () => {
  currentPage = "home";
  laterPage.classList.remove("is-open");
  document.querySelector(".app-shell").classList.remove("is-page-behind");

  window.setTimeout(() => {
    laterPage.hidden = true;
  }, 320);
};

const showToast = (message) => {
  window.clearTimeout(toastTimer);
  toastMessage.textContent = message;
  toastMessage.hidden = false;

  window.requestAnimationFrame(() => {
    toastMessage.classList.add("is-visible");
  });

  toastTimer = window.setTimeout(() => {
    toastMessage.classList.remove("is-visible");

    window.setTimeout(() => {
      toastMessage.hidden = true;
    }, 220);
  }, 1800);
};

const isAnySheetOpen = () => {
  return !modal.hidden || !detailSheet.hidden || !trashSheet.hidden || !completeConfirm.hidden || !laterMenuSheet.hidden;
};

const openModal = () => {
  modal.hidden = false;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    modal.classList.add("is-open");
    backdrop.classList.add("is-open");
    titleInput.focus();
  });
};

const openHomeAddModal = () => {
  addTarget = "now";
  openModal();
};

const openLaterAddModal = () => {
  addTarget = "later";
  openModal();
};

const closeModal = () => {
  modal.classList.remove("is-open");

  if (detailSheet.hidden && trashSheet.hidden && completeConfirm.hidden) {
    backdrop.classList.remove("is-open");
  }

  window.setTimeout(() => {
    modal.hidden = true;

    if (!isAnySheetOpen()) {
      backdrop.hidden = true;
    }
  }, 260);
};

const renderDetailView = (task) => {
  detailIcon.textContent = task.emoji;
  detailTitle.textContent = task.title;
  detailText.textContent = task.detail;
  detailDeadline.textContent = task.deadline;
  detailMemo.textContent = task.memo;
};

const showDetailViewMode = () => {
  detailList.hidden = false;
  detailViewActions.hidden = false;
  detailEditForm.hidden = true;
};

const showDetailEditMode = () => {
  if (!selectedCard && selectedLaterIndex === null) {
    return;
  }

  const task = selectedCard ? getTaskFromCard(selectedCard) : laterTasks[selectedLaterIndex];

  editEmojiInput.value = task.emoji;
  editTitleInput.value = task.title;
  editDetailInput.value = task.detail;
  editDeadlineInput.value = task.deadline;
  editMemoInput.value = task.memo;

  detailList.hidden = true;
  detailViewActions.hidden = true;
  detailEditForm.hidden = false;
  editTitleInput.focus();
};

const openDetailSheet = (card) => {
  selectedCard = card;
  selectedLaterIndex = null;
  renderDetailView(getTaskFromCard(card));
  showDetailViewMode();

  detailSheet.hidden = false;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    detailSheet.classList.add("is-open");
    backdrop.classList.add("is-open");
  });
};

const closeDetailSheet = () => {
  detailSheet.classList.remove("is-open");

  if (modal.hidden && trashSheet.hidden && completeConfirm.hidden) {
    backdrop.classList.remove("is-open");
  }

  window.setTimeout(() => {
    detailSheet.hidden = true;
    selectedCard = null;
    selectedLaterIndex = null;
    showDetailViewMode();

    if (!isAnySheetOpen()) {
      backdrop.hidden = true;
    }
  }, 260);
};

const openCompleteConfirm = (card) => {
  completeTargetCard = card;
  completeConfirm.hidden = false;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    completeConfirm.classList.add("is-open");
    backdrop.classList.add("is-open");
  });
};

const closeCompleteConfirm = () => {
  completeConfirm.classList.remove("is-open");

  if (modal.hidden && detailSheet.hidden && trashSheet.hidden) {
    backdrop.classList.remove("is-open");
  }

  window.setTimeout(() => {
    completeConfirm.hidden = true;
    completeTargetCard = null;

    if (!isAnySheetOpen()) {
      backdrop.hidden = true;
    }
  }, 260);
};

const renderTrashList = () => {
  trashList.innerHTML = "";

  if (completedTasks.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "trash-empty";
    emptyMessage.textContent = "完了したタスクはありません";
    trashList.append(emptyMessage);
    return;
  }

  completedTasks.forEach((task, index) => {
    const item = document.createElement("article");
    item.className = "trash-item";

    const main = document.createElement("div");
    main.className = "trash-item-main";

    const icon = document.createElement("div");
    icon.className = "trash-item-icon";
    icon.textContent = task.emoji || "✨";

    const copy = document.createElement("div");
    copy.className = "trash-item-copy";

    const title = document.createElement("h3");
    title.textContent = task.title;

    const memo = document.createElement("p");
    memo.textContent = task.memo || task.detail || "メモはありません";

    const actions = document.createElement("div");
    actions.className = "trash-item-actions";

    const restoreButton = document.createElement("button");
    restoreButton.className = "trash-restore";
    restoreButton.type = "button";
    restoreButton.textContent = "元に戻す";
    restoreButton.dataset.index = index;

    const deleteButton = document.createElement("button");
    deleteButton.className = "trash-delete";
    deleteButton.type = "button";
    deleteButton.textContent = "完全削除";
    deleteButton.dataset.index = index;

    copy.append(title, memo);
    main.append(icon, copy);
    actions.append(restoreButton, deleteButton);
    item.append(main, actions);
    trashList.append(item);
  });
};

const openTrashSheet = () => {
  renderTrashList();
  trashSheet.hidden = false;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    trashSheet.classList.add("is-open");
    backdrop.classList.add("is-open");
  });
};

const closeTrashSheet = () => {
  trashSheet.classList.remove("is-open");

  if (modal.hidden && detailSheet.hidden && completeConfirm.hidden) {
    backdrop.classList.remove("is-open");
  }

  window.setTimeout(() => {
    trashSheet.hidden = true;

    if (!isAnySheetOpen()) {
      backdrop.hidden = true;
    }
  }, 260);
};

const openLaterMenu = (index) => {
  selectedLaterIndex = index;
  laterMenuSheet.hidden = false;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    laterMenuSheet.classList.add("is-open");
    backdrop.classList.add("is-open");
  });
};

const closeLaterMenu = () => {
  laterMenuSheet.classList.remove("is-open");

  if (modal.hidden && detailSheet.hidden && completeConfirm.hidden && trashSheet.hidden) {
    backdrop.classList.remove("is-open");
  }

  window.setTimeout(() => {
    laterMenuSheet.hidden = true;

    if (!isAnySheetOpen()) {
      backdrop.hidden = true;
    }
  }, 260);
};

const closeOpenSheet = () => {
  if (!laterMenuSheet.hidden) {
    closeLaterMenu();
    return;
  }

  if (!completeConfirm.hidden) {
    closeCompleteConfirm();
    return;
  }

  if (!trashSheet.hidden) {
    closeTrashSheet();
    return;
  }

  if (!detailSheet.hidden) {
    closeDetailSheet();
    return;
  }

  if (!modal.hidden) {
    closeModal();
  }
};

function createTaskCard({ emoji, title, detail, deadline, memo, color }) {
  const card = document.createElement("article");
  const colorClass = color || cardColors[Math.floor(Math.random() * cardColors.length)];
  const displayMemo = memo || detail || "今やること";

  card.className = `task-card ${colorClass}`;
  card.dataset.detail = detail || displayMemo;
  card.dataset.deadline = deadline || "未設定";
  card.dataset.memo = memo || "メモはありません";

  const emojiElement = document.createElement("span");
  emojiElement.className = "task-emoji";
  emojiElement.setAttribute("aria-hidden", "true");
  emojiElement.textContent = emoji || "✨";

  const titleElement = document.createElement("h3");
  titleElement.textContent = title;

  const memoElement = document.createElement("p");
  memoElement.textContent = displayMemo;

  card.append(emojiElement, titleElement, memoElement);

  return card;
}

const updateTaskCard = (card, task) => {
  card.querySelector(".task-emoji").textContent = task.emoji;
  card.querySelector("h3").textContent = task.title;
  card.querySelector("p").textContent = task.memo || task.detail || "今やること";
  card.dataset.detail = task.detail || "今やること";
  card.dataset.deadline = task.deadline || "未設定";
  card.dataset.memo = task.memo || "メモはありません";
};

const addTaskToScreen = (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();
  const memo = memoInput.value.trim();

  if (title === "") {
    titleInput.focus();
    return;
  }

  const newTask = createTaskCard({
    emoji: emojiInput.value.trim(),
    title,
    detail: memo || "今やること",
    deadline: "未設定",
    memo: memo || "メモはありません",
  });

  if (addTarget === "later") {
    laterTasks.unshift(getTaskFromCard(newTask));
    updateTaskCount();
    saveTasks();
    renderLaterPageList();
    resetForm();
    closeModal();
    return;
  }

  taskGrid.prepend(newTask);

  while (taskGrid.querySelectorAll(".task-card").length > MAX_TASK_COUNT) {
    taskGrid.lastElementChild.remove();
  }

  updateTaskCount();
  saveTasks();
  resetForm();
  closeModal();
};

const saveEditedTask = (event) => {
  event.preventDefault();

  if (!selectedCard && selectedLaterIndex === null) {
    return;
  }

  const title = editTitleInput.value.trim();

  if (title === "") {
    editTitleInput.focus();
    return;
  }

  const editedTask = {
    emoji: editEmojiInput.value.trim() || "✨",
    title,
    detail: editDetailInput.value.trim() || "今やること",
    deadline: editDeadlineInput.value.trim() || "未設定",
    memo: editMemoInput.value.trim() || "メモはありません",
  };

  if (selectedCard) {
    updateTaskCard(selectedCard, editedTask);
    renderDetailView(getTaskFromCard(selectedCard));
  } else {
    laterTasks[selectedLaterIndex] = {
      ...laterTasks[selectedLaterIndex],
      ...editedTask,
    };
    renderDetailView(laterTasks[selectedLaterIndex]);
    renderLaterPageList();
  }

  saveTasks();
  closeDetailSheet();
};

const openLaterDetailForEdit = (index) => {
  selectedCard = null;
  selectedLaterIndex = index;
  renderDetailView(laterTasks[index]);
  showDetailEditMode();
  detailSheet.hidden = false;
  backdrop.hidden = false;

  window.requestAnimationFrame(() => {
    detailSheet.classList.add("is-open");
    backdrop.classList.add("is-open");
  });
};

const moveLaterTaskToNow = (index) => {
  if (getNowTaskCount() >= MAX_TASK_COUNT) {
    showToast("今やることは最大6件です");
    return;
  }

  const [task] = laterTasks.splice(index, 1);

  if (!task) {
    return;
  }

  taskGrid.prepend(createTaskCard(task));
  updateTaskCount();
  saveTasks();
  renderLaterPageList();
  closeLaterMenu();
  closeLaterPage();
};

const deleteLaterTask = (index) => {
  laterTasks.splice(index, 1);
  updateTaskCount();
  saveTasks();
  renderLaterPageList();
  closeLaterMenu();
};

const editLaterTaskFromMenu = () => {
  const index = selectedLaterIndex;

  if (index === null) {
    return;
  }

  closeLaterMenu();

  window.setTimeout(() => {
    openLaterDetailForEdit(index);
  }, 220);
};

// カードを完了済みにします。
// 画面から消す前に、ゴミ箱用の一覧へ完了日時付きで保存します。
const completeTask = () => {
  if (!completeTargetCard) {
    return;
  }

  const card = completeTargetCard;
  const completedTask = {
    ...getTaskFromCard(card),
    completedAt: new Date().toISOString(),
  };

  completedTasks.unshift(completedTask);
  card.classList.add("is-completing");
  closeCompleteConfirm();

  window.setTimeout(() => {
    card.remove();
    updateTaskCount();
    saveTasks();
  }, 280);
};

// カードを普通にタップしたときは、内容を確認できるように詳細を開きます。
const openTaskDetailByTap = (event) => {
  const card = event.target.closest(".task-card");

  if (!card || !modal.hidden || !detailSheet.hidden || !completeConfirm.hidden || !trashSheet.hidden) {
    return;
  }

  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }

  openDetailSheet(card);
};

const restoreCompletedTask = (index) => {
  if (getNowTaskCount() >= MAX_TASK_COUNT) {
    showToast("今やることは最大6件です。");
    return;
  }

  const [task] = completedTasks.splice(index, 1);

  if (!task) {
    return;
  }

  const { completedAt, ...restoredTask } = task;
  taskGrid.prepend(createTaskCard(restoredTask));
  updateTaskCount();
  saveTasks();
  renderTrashList();
};

const deleteCompletedTask = (index) => {
  completedTasks.splice(index, 1);
  saveTasks();
  renderTrashList();
};

const handleTrashAction = (event) => {
  const restoreButton = event.target.closest(".trash-restore");
  const deleteButton = event.target.closest(".trash-delete");

  if (restoreButton) {
    restoreCompletedTask(Number(restoreButton.dataset.index));
    return;
  }

  if (deleteButton) {
    deleteCompletedTask(Number(deleteButton.dataset.index));
  }
};

const getDropArea = (x, y) => {
  const element = document.elementFromPoint(x, y);

  if (!element) {
    return null;
  }

  if (element.closest(".trash-open")) {
    return "trash";
  }

  if (element.closest(".later-section")) {
    return "later";
  }

  if (element.closest(".task-grid")) {
    return "now";
  }

  // 指やマウスが少し近づいただけでも、置ける場所が分かるようにします。
  // ぴったり重なった瞬間だけ光るより、Apple風にやわらかく感じます。
  const getDistanceFromRect = (rect) => {
    const nearestX = Math.max(rect.left, Math.min(x, rect.right));
    const nearestY = Math.max(rect.top, Math.min(y, rect.bottom));

    return Math.hypot(x - nearestX, y - nearestY);
  };

  const nowDistance = getDistanceFromRect(taskGrid.getBoundingClientRect());
  const laterDistance = getDistanceFromRect(laterSection.getBoundingClientRect());
  const trashDistance = getDistanceFromRect(trashOpenButton.getBoundingClientRect());
  const nearbyDistance = 36;

  if (nowDistance <= nearbyDistance || laterDistance <= nearbyDistance || trashDistance <= nearbyDistance) {
    const distances = [
      { area: "now", distance: nowDistance },
      { area: "later", distance: laterDistance },
      { area: "trash", distance: trashDistance },
    ];

    distances.sort((a, b) => a.distance - b.distance);
    return distances[0].area;
  }

  return null;
};

const setDropHighlight = (area) => {
  taskGrid.classList.toggle("is-drop-target", area === "now");
  laterSection.classList.toggle("is-drop-target", area === "later");
  trashOpenButton.classList.toggle("is-drop-target", area === "trash");
};

const clearDropHighlight = () => {
  taskGrid.classList.remove("is-drop-target");
  laterSection.classList.remove("is-drop-target");
  trashOpenButton.classList.remove("is-drop-target");
};

// グリッド内で、どのカードの前後に入れるかを決めます。
const movePlaceholderInGrid = (x, y) => {
  const target = document.elementFromPoint(x, y)?.closest(".task-card");

  if (!dragState.placeholder) {
    dragState.placeholder = document.createElement("div");
    dragState.placeholder.className = "drag-placeholder";
    dragState.placeholder.style.height = `${dragState.card.getBoundingClientRect().height}px`;
    dragState.placeholder.style.gridColumn = "span 1";
  }

  if (target && target.parentElement === taskGrid && target !== dragState.card) {
    const rect = target.getBoundingClientRect();
    const shouldInsertAfter = y > rect.top + rect.height / 2;

    if (shouldInsertAfter) {
      target.after(dragState.placeholder);
    } else {
      target.before(dragState.placeholder);
    }

    return;
  }

  if (getDropArea(x, y) === "now" && dragState.placeholder.parentElement !== taskGrid) {
    taskGrid.append(dragState.placeholder);
  }
};

const moveDraggedCard = (x, y) => {
  dragState.targetX = x - dragState.offsetX;
  dragState.targetY = y - dragState.offsetY - 8;

  if (!dragState.animationFrame) {
    dragState.animationFrame = window.requestAnimationFrame(animateDraggedCard);
  }
};

// ドラッグ中のカードを、指やマウスへ少しなめらかに追従させます。
// いきなり座標を変えず、現在地から目的地へ少しずつ近づけると自然に見えます。
const animateDraggedCard = () => {
  if (!dragState?.hasLifted) {
    return;
  }

  dragState.currentX += (dragState.targetX - dragState.currentX) * 0.36;
  dragState.currentY += (dragState.targetY - dragState.currentY) * 0.36;
  dragState.card.style.transform = `translate3d(${dragState.currentX}px, ${dragState.currentY}px, 0) scale(1.05)`;

  const distance = Math.hypot(
    dragState.targetX - dragState.currentX,
    dragState.targetY - dragState.currentY,
  );

  if (distance > 0.5) {
    dragState.animationFrame = window.requestAnimationFrame(animateDraggedCard);
  } else {
    dragState.animationFrame = null;
  }
};

const beginDrag = () => {
  if (!dragState || !dragState.card.isConnected) {
    if (dragState?.source !== "later") {
      return;
    }
  }

  if (dragState.source === "later" && getNowTaskCount() >= MAX_TASK_COUNT) {
    showToast("今やることは最大6件です。");
    dragState = null;
    return;
  }

  const { card, startX, startY } = dragState;
  const sampleCardRect = taskGrid.querySelector(".task-card")?.getBoundingClientRect();
  const rect = dragState.source === "later"
    ? {
        left: laterSection.getBoundingClientRect().left + 16,
        top: laterSection.getBoundingClientRect().top,
        width: sampleCardRect?.width || 160,
        height: sampleCardRect?.height || 174,
      }
    : card.getBoundingClientRect();

  if (dragState.source === "now") {
    const placeholder = document.createElement("div");

    placeholder.className = "drag-placeholder";
    placeholder.style.height = `${rect.height}px`;
    placeholder.style.gridColumn = "span 1";
    card.after(placeholder);
    dragState.placeholder = placeholder;
  }

  dragState.offsetX = startX - rect.left;
  dragState.offsetY = startY - rect.top;
  dragState.currentX = rect.left;
  dragState.currentY = rect.top - 8;
  dragState.targetX = rect.left;
  dragState.targetY = rect.top - 8;
  dragState.hasLifted = true;

  card.classList.add("is-dragging");
  card.style.position = "fixed";
  card.style.left = "0";
  card.style.top = "0";
  card.style.width = `${rect.width}px`;
  card.style.height = `${rect.height}px`;
  card.style.margin = "0";
  card.style.transform = `translate3d(${dragState.currentX}px, ${dragState.currentY}px, 0) scale(1.05)`;

  document.body.append(card);
  moveDraggedCard(startX, startY);
  setDropHighlight(dragState.source === "later" ? "now" : "now");
};

const resetDraggedCardStyle = (card) => {
  card.classList.remove("is-dragging");
  card.classList.add("is-settling");
  card.style.position = "";
  card.style.left = "";
  card.style.top = "";
  card.style.width = "";
  card.style.height = "";
  card.style.margin = "";
  card.style.transform = "";

  window.setTimeout(() => {
    card.classList.remove("is-settling");
  }, 300);
};

const animateCardIntoTrash = (card, dropX, dropY, onComplete) => {
  const cardRect = card.getBoundingClientRect();
  const trashRect = trashOpenButton.getBoundingClientRect();
  const startLeft = dropX - cardRect.width / 2;
  const startTop = dropY - cardRect.height / 2;
  const moveX = trashRect.left + trashRect.width / 2 - dropX;
  const moveY = trashRect.top + trashRect.height / 2 - dropY;

  // 手を離した場所を、吸い込みアニメーションの開始位置として固定します。
  // 先にこの位置をブラウザへ確定させてから動かすことで、右側などから始まるズレを防ぎます。
  card.classList.remove("is-dragging");
  card.style.transition = "none";
  card.style.position = "fixed";
  card.style.left = `${startLeft}px`;
  card.style.top = `${startTop}px`;
  card.style.width = `${cardRect.width}px`;
  card.style.height = `${cardRect.height}px`;
  card.style.margin = "0";
  card.style.transform = "translate3d(0, 0, 0) scale(1)";
  card.style.setProperty("--trash-x", `${moveX}px`);
  card.style.setProperty("--trash-y", `${moveY}px`);

  // ここで一度レイアウトを確定させます。
  // これがないと、開始位置を描画する前に吸い込み先へ移動してしまうことがあります。
  card.getBoundingClientRect();

  window.requestAnimationFrame(() => {
    card.style.transition = "";
    card.classList.add("is-sucked-to-trash");
  });

  window.setTimeout(() => {
    card.classList.remove("is-sucked-to-trash");
    card.style.transition = "";
    card.style.removeProperty("--trash-x");
    card.style.removeProperty("--trash-y");
    card.style.position = "";
    card.style.left = "";
    card.style.top = "";
    card.style.width = "";
    card.style.height = "";
    card.style.margin = "";
    card.style.transform = "";
    onComplete();
  }, 560);
};

const cancelLongPress = () => {
  window.clearTimeout(longPressTimer);
};

const preventNextCardClick = () => {
  suppressNextClick = true;

  window.setTimeout(() => {
    suppressNextClick = false;
  }, 350);
};

const finishDrag = (x, y) => {
  if (!dragState) {
    return;
  }

  cancelLongPress();
  clearDropHighlight();

  const { card, placeholder, hasLifted, hasMoved, source, laterIndex } = dragState;

  if (dragState.animationFrame) {
    window.cancelAnimationFrame(dragState.animationFrame);
  }

  if (!hasLifted) {
    dragState = null;
    return;
  }

  const dropArea = getDropArea(x, y);

  // 長押ししたけれど動かさずに離した場合は、完了確認を開きます。
  // ドラッグしたい場合は、長押し後にそのままカードを動かします。
  if (!hasMoved) {
    resetDraggedCardStyle(card);

    if (source === "now") {
      placeholder.replaceWith(card);
      dragState = null;
      preventNextCardClick();
      openCompleteConfirm(card);
      return;
    }

    card.remove();
    dragState = null;
    preventNextCardClick();
    return;
  }

  preventNextCardClick();

  if (dropArea === "trash") {
    const completedTask = {
      ...getTaskFromCard(card),
      completedAt: new Date().toISOString(),
    };

    if (source === "later") {
      laterTasks.splice(laterIndex, 1);
    }

    completedTasks.unshift(completedTask);
    placeholder?.remove();

    animateCardIntoTrash(card, x, y, () => {
      card.remove();
      updateTaskCount();
      saveTasks();
      showToast("ゴミ箱に移動しました");
    });

    dragState = null;
    return;
  }

  resetDraggedCardStyle(card);

  if (dropArea === "later") {
    if (source === "now") {
      laterTasks.unshift(getTaskFromCard(card));
      placeholder.remove();
      card.remove();
    } else {
      placeholder?.remove();
      card.remove();
    }
  } else if (dropArea === "now") {
    if (source === "later" && getNowTaskCount() >= MAX_TASK_COUNT) {
      placeholder?.remove();
      card.remove();
      showToast("今やることは最大6件です。");
      updateTaskCount();
      saveTasks();
      dragState = null;
      return;
    }

    if (source === "later") {
      laterTasks.splice(laterIndex, 1);
    }

    if (placeholder?.parentElement) {
      placeholder.replaceWith(card);
    } else {
      taskGrid.append(card);
    }
  } else {
    if (source === "now") {
      placeholder.replaceWith(card);
    } else {
      placeholder?.remove();
      card.remove();
    }
  }

  updateTaskCount();
  saveTasks();
  dragState = null;
};

const startLongPress = (event) => {
  const card = event.target.closest(".task-card");

  if (!card || !modal.hidden || !detailSheet.hidden) {
    return;
  }

  dragState = {
    card,
    source: "now",
    startX: event.clientX,
    startY: event.clientY,
    hasLifted: false,
    hasMoved: false,
    placeholder: null,
  };

  longPressTimer = window.setTimeout(beginDrag, LONG_PRESS_TIME);
};

const startLaterLongPress = (event) => {
  if (laterTasks.length === 0 || !modal.hidden || !detailSheet.hidden) {
    return;
  }

  dragState = {
    card: createTaskCard(laterTasks[0]),
    source: "later",
    laterIndex: 0,
    startX: event.clientX,
    startY: event.clientY,
    hasLifted: false,
    hasMoved: false,
    placeholder: null,
  };

  longPressTimer = window.setTimeout(beginDrag, LONG_PRESS_TIME);
};

const handlePointerMove = (event) => {
  if (laterDragState) {
    moveLaterListDrag(event);
    return;
  }

  if (!dragState) {
    return;
  }

  const movedDistance = Math.hypot(
    event.clientX - dragState.startX,
    event.clientY - dragState.startY,
  );

  if (!dragState.hasLifted) {
    if (movedDistance > DRAG_MOVE_THRESHOLD) {
      cancelLongPress();
      dragState = null;
    }

    return;
  }

  event.preventDefault();

  if (movedDistance > DRAG_MOVE_THRESHOLD) {
    dragState.hasMoved = true;
  }

  const dropArea = getDropArea(event.clientX, event.clientY);
  setDropHighlight(dropArea);
  moveDraggedCard(event.clientX, event.clientY);

  if (dropArea === "now") {
    movePlaceholderInGrid(event.clientX, event.clientY);
  }
};

const handlePointerUp = (event) => {
  if (laterDragState) {
    finishLaterListDrag();
    return;
  }

  finishDrag(event.clientX, event.clientY);
};

const beginLaterListDrag = () => {
  if (!laterDragState) {
    return;
  }

  const { item, startX, startY } = laterDragState;
  const rect = item.getBoundingClientRect();
  const placeholder = document.createElement("div");

  placeholder.className = "later-list-placeholder";
  placeholder.style.height = `${rect.height}px`;
  item.after(placeholder);

  laterDragState.placeholder = placeholder;
  laterDragState.offsetX = startX - rect.left;
  laterDragState.offsetY = startY - rect.top;
  laterDragState.currentX = rect.left;
  laterDragState.currentY = rect.top;
  laterDragState.hasLifted = true;

  item.classList.add("is-dragging");
  item.style.position = "fixed";
  item.style.left = "0";
  item.style.top = "0";
  item.style.width = `${rect.width}px`;
  item.style.height = `${rect.height}px`;
  item.style.margin = "0";
  item.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.02)`;
  document.body.append(item);
};

const moveLaterListPlaceholder = (y) => {
  const target = document.elementFromPoint(laterDragState.startX, y)?.closest(".later-task-item");

  if (target && target.parentElement === laterPageList && target !== laterDragState.item) {
    const rect = target.getBoundingClientRect();

    if (y > rect.top + rect.height / 2) {
      target.after(laterDragState.placeholder);
    } else {
      target.before(laterDragState.placeholder);
    }
  }
};

const startLaterListPress = (event) => {
  const item = event.target.closest(".later-task-item");

  if (!item || !modal.hidden || !detailSheet.hidden || !laterMenuSheet.hidden) {
    return;
  }

  laterDragState = {
    item,
    index: Number(item.dataset.index),
    startX: event.clientX,
    startY: event.clientY,
    hasLifted: false,
    hasMoved: false,
    placeholder: null,
  };

  longPressTimer = window.setTimeout(beginLaterListDrag, LONG_PRESS_TIME);
};

const moveLaterListDrag = (event) => {
  if (!laterDragState) {
    return;
  }

  const movedDistance = Math.hypot(
    event.clientX - laterDragState.startX,
    event.clientY - laterDragState.startY,
  );

  if (!laterDragState.hasLifted) {
    if (movedDistance > DRAG_MOVE_THRESHOLD) {
      cancelLongPress();
      laterDragState = null;
    }

    return;
  }

  event.preventDefault();

  if (movedDistance > DRAG_MOVE_THRESHOLD) {
    laterDragState.hasMoved = true;
  }

  const x = event.clientX - laterDragState.offsetX;
  const y = event.clientY - laterDragState.offsetY - 6;
  laterDragState.item.style.transform = `translate3d(${x}px, ${y}px, 0) scale(1.02)`;
  moveLaterListPlaceholder(event.clientY);
};

const finishLaterListDrag = () => {
  if (!laterDragState) {
    return;
  }

  cancelLongPress();

  const { item, index, placeholder, hasLifted, hasMoved } = laterDragState;

  if (!hasLifted) {
    laterDragState = null;
    return;
  }

  item.classList.remove("is-dragging");
  item.style.position = "";
  item.style.left = "";
  item.style.top = "";
  item.style.width = "";
  item.style.height = "";
  item.style.margin = "";
  item.style.transform = "";

  if (!hasMoved) {
    placeholder.replaceWith(item);
    laterDragState = null;
    openLaterMenu(index);
    return;
  }

  placeholder.replaceWith(item);

  const newIndex = [...laterPageList.querySelectorAll(".later-task-item")].indexOf(item);
  const [movedTask] = laterTasks.splice(index, 1);
  laterTasks.splice(newIndex, 0, movedTask);
  saveTasks();
  renderLaterPageList();
  laterDragState = null;
};

loadTasks();
updateTaskCount();

addButton.addEventListener("click", openHomeAddModal);
laterAddButton.addEventListener("click", openLaterAddModal);
trashOpenButton.addEventListener("click", openTrashSheet);
trashCloseButton.addEventListener("click", closeTrashSheet);
laterOpenButton.addEventListener("click", (event) => {
  event.stopPropagation();
  openLaterPage();
});
laterBackButton.addEventListener("click", closeLaterPage);
titleInput.addEventListener("input", updateSubmitButton);
taskForm.addEventListener("submit", addTaskToScreen);

closeButtons.forEach((button) => {
  button.addEventListener("click", closeOpenSheet);
});

detailCloseButton.addEventListener("click", closeDetailSheet);
detailEditButton.addEventListener("click", showDetailEditMode);
detailCancelButton.addEventListener("click", showDetailViewMode);
detailEditForm.addEventListener("submit", saveEditedTask);
completeCancelButton.addEventListener("click", closeCompleteConfirm);
completeYesButton.addEventListener("click", completeTask);
trashList.addEventListener("click", handleTrashAction);
laterMenuCancelButton.addEventListener("click", closeLaterMenu);
laterMenuMoveButton.addEventListener("click", () => moveLaterTaskToNow(selectedLaterIndex));
laterMenuEditButton.addEventListener("click", editLaterTaskFromMenu);
laterMenuDeleteButton.addEventListener("click", () => deleteLaterTask(selectedLaterIndex));

taskGrid.addEventListener("pointerdown", startLongPress);
taskGrid.addEventListener("click", openTaskDetailByTap);
laterSection.addEventListener("pointerdown", startLaterLongPress);
laterPageList.addEventListener("pointerdown", startLaterListPress);
document.addEventListener("pointermove", handlePointerMove, { passive: false });
document.addEventListener("pointerup", handlePointerUp);
document.addEventListener("pointercancel", handlePointerUp);

// スマホやPCで長押ししたとき、ブラウザ標準メニューが出にくいようにします。
taskGrid.addEventListener("contextmenu", (event) => {
  if (event.target.closest(".task-card")) {
    event.preventDefault();
  }
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeOpenSheet();
  }
});
