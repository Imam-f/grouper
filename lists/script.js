let draggedElement = null;
let draggedItems = [];
let selectedItems = new Set();
let lastClickedItem = null;
let groupCounter = 0;

// Preset colors for groups
const GROUP_COLORS = [
  "#3a6ea5",
  "#e94560",
  "#f39c12",
  "#27ae60",
  "#9b59b6",
  "#1abc9c",
  "#e74c3c",
  "#3498db",
  "#2ecc71",
  "#f1c40f",
];

/* ---------- Initialization ---------- */

function init() {
  document.addEventListener("keydown", handleKeyDown);

  document.getElementById("list").addEventListener("click", (e) => {
    if (e.target.id === "list" || e.target.classList.contains("drop-zone")) {
      clearSelection();
    }
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest(".color-picker-wrapper")) {
      document.querySelectorAll(".color-palette.visible").forEach((p) => {
        p.classList.remove("visible");
      });
    }
  });

  setupFileUpload();
}

function setupFileUpload() {
  const fileInput = document.getElementById("fileInput");
  const uploadArea = document.getElementById("uploadArea");

  fileInput.addEventListener("change", (e) => {
    if (e.target.files.length > 0) {
      handleFile(e.target.files[0]);
    }
  });

  uploadArea.addEventListener("dragover", (e) => {
    e.preventDefault();
    uploadArea.classList.add("drag-over");
  });

  uploadArea.addEventListener("dragleave", () => {
    uploadArea.classList.remove("drag-over");
  });

  uploadArea.addEventListener("drop", (e) => {
    e.preventDefault();
    uploadArea.classList.remove("drag-over");
    if (e.dataTransfer.files.length > 0) {
      handleFile(e.dataTransfer.files[0]);
    }
  });
}

function handleFile(file) {
  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const data = JSON.parse(e.target.result);
      parseAndRender(data);
    } catch (err) {
      showToast("Failed to parse JSON: " + err.message, true);
    }
  };
  reader.readAsText(file);
}

/* ---------- Schema Detection & Parsing ---------- */

function parseAndRender(data) {
  const list = document.getElementById("list");
  const uploadArea = document.getElementById("uploadArea");

  list.innerHTML = "";
  clearSelection();
  groupCounter = 0;

  // Detect schema version
  if (data.version === 2 && Array.isArray(data.data)) {
    // New schema (version 2)
    renderSchemaV2(data.data, list);
    showToast("Loaded saved groups format");
  } else if (Array.isArray(data) && data.length > 0 && data[0].windows) {
    // Original schema (browser tabs)
    renderSchemaV1(data[0], list);
    showToast("Loaded browser tabs format");
  } else {
    showToast("Unknown JSON format", true);
    return;
  }

  uploadArea.classList.add("hidden");
  list.classList.add("visible");

  document.getElementById("collapseBtn").disabled = false;
  document.getElementById("expandBtn").disabled = false;
  document.getElementById("addGroupBtn").disabled = false;
  document.getElementById("saveBtn").disabled = false;

  updateAllGroupCounts();
  updateDropZones();
}

/* ---------- Schema V1 (Original Browser Tabs) ---------- */

function renderSchemaV1(data, container) {
  const windows = data.windows || {};
  const windowIds = Object.keys(windows);

  if (windowIds.length === 0) {
    showToast("No windows found in the data", true);
    return;
  }

  windowIds.forEach((windowId, index) => {
    const tabs = windows[windowId];
    const tabEntries = Object.entries(tabs);

    const group = createGroup(`🪟 Window ${index + 1}`, windowId);
    const content = group.querySelector(".group-content");

    tabEntries.forEach(([tabId, tabData]) => {
      const item = createTabItem(tabId, tabData);
      content.appendChild(item);
    });

    container.appendChild(group);
    triggerGroupedAnimation(group);
  });
}

/* ---------- Schema V2 (Saved Groups) ---------- */

function renderSchemaV2(items, container) {
  items.forEach((itemData) => {
    const element = createElementFromV2(itemData);
    if (element) {
      container.appendChild(element);
      triggerGroupedAnimation(element);
    }
  });
}

function createElementFromV2(itemData) {
  if (itemData.type === "group") {
    const group = createGroup(
      itemData.title || "Untitled Group",
      itemData.id,
      itemData.color || "#3a6ea5"
    );
    const content = group.querySelector(".group-content");

    if (itemData.collapsed) {
      content.classList.add("collapsed");
      const toggleBtn = group.querySelector(
        ".group-actions button[title='Toggle']"
      );
      if (toggleBtn) toggleBtn.textContent = "▶";
    }

    if (Array.isArray(itemData.children)) {
      itemData.children.forEach((child) => {
        const childElement = createElementFromV2(child);
        if (childElement) {
          content.appendChild(childElement);
        }
      });
    }

    return group;
  } else if (itemData.type === "item") {
    return createTabItem(itemData.tabId || itemData.id, {
      title: itemData.title,
      url: itemData.url,
      favIconUrl: itemData.favIconUrl,
    });
  }

  return null;
}

/* ---------- Save to JSON (Schema V2) ---------- */

function saveToJson() {
  const list = document.getElementById("list");
  if (!list.classList.contains("visible")) return;

  const data = {
    version: 2,
    savedAt: new Date().toISOString(),
    data: serializeContainer(list),
  };

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = `tabs-${formatDate(new Date())}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast("Saved successfully!");
}

function serializeContainer(container) {
  const items = [];
  const children = Array.from(container.children).filter(
    (c) => !c.classList.contains("drop-zone")
  );

  children.forEach((child) => {
    if (child.classList.contains("item")) {
      items.push(serializeItem(child));
    } else if (child.classList.contains("group")) {
      items.push(serializeGroup(child));
    }
  });

  return items;
}

function serializeItem(element) {
  return {
    type: "item",
    id: element.dataset.tabId || generateId(),
    title: element.querySelector(".tab-title")?.textContent || "Untitled",
    url: element.querySelector(".tab-url")?.textContent || "",
    favIconUrl: element.querySelector(".favicon")?.src || "",
  };
}

function serializeGroup(element) {
  const content = element.querySelector(":scope > .group-content");
  const titleText = element.querySelector(".title-text");
  const isCollapsed = content?.classList.contains("collapsed");
  const color =
    getComputedStyle(element).getPropertyValue("--group-color").trim() ||
    "#3a6ea5";

  return {
    type: "group",
    id: element.dataset.groupId || generateId(),
    title: titleText?.textContent || "Untitled Group",
    color: color,
    collapsed: isCollapsed,
    children: content ? serializeContainer(content) : [],
  };
}

function generateId() {
  return "id-" + Math.random().toString(36).substr(2, 9);
}

function formatDate(date) {
  return date.toISOString().slice(0, 10).replace(/-/g, "");
}

/* ---------- Toast Notification ---------- */

function showToast(message, isError = false) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");

  setTimeout(() => {
    toast.classList.remove("visible");
  }, 3000);
}

/* ---------- Create Elements ---------- */

function createGroup(title, id, color = "#3a6ea5") {
  const group = document.createElement("div");
  group.className = "group";
  group.dataset.type = "group";
  group.dataset.groupId = id || `group-${++groupCounter}`;
  group.draggable = true;
  group.style.setProperty("--group-color", color);

  group.innerHTML = `
    <div class="group-header">
      <span class="group-title">
        <span class="title-text" title="Double-click to rename">${escapeHtml(title)}</span>
        <span class="tab-count">0 items</span>
      </span>
      <div class="group-actions">
        <div class="color-picker-wrapper">
          <button class="color-picker-btn" title="Change color" style="background: ${color}"></button>
          <div class="color-palette">
            ${GROUP_COLORS.map(
              (c) =>
                `<div class="color-option${c === color ? " selected" : ""}" style="background: ${c}" data-color="${c}"></div>`
            ).join("")}
            <div class="custom-color-wrapper">
              <input type="color" class="custom-color-input" value="${color}" />
              <span class="custom-color-label">Custom</span>
            </div>
          </div>
        </div>
        <button onclick="renameGroup(this)" title="Rename">✏️</button>
        <button onclick="ungroupAll(this)" title="Ungroup">⤴</button>
        <button onclick="toggleGroup(this)" title="Toggle">▼</button>
      </div>
    </div>
    <div class="group-content"></div>
  `;

  const header = group.querySelector(".group-header");
  const content = group.querySelector(".group-content");
  const titleText = group.querySelector(".title-text");
  const colorPickerBtn = group.querySelector(".color-picker-btn");
  const colorPalette = group.querySelector(".color-palette");
  const customColorInput = group.querySelector(".custom-color-input");

  titleText.addEventListener("dblclick", (e) => {
    e.stopPropagation();
    startRenaming(group);
  });

  colorPickerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    document.querySelectorAll(".color-palette.visible").forEach((p) => {
      if (p !== colorPalette) p.classList.remove("visible");
    });
    colorPalette.classList.toggle("visible");
  });

  colorPalette.addEventListener("click", (e) => {
    e.stopPropagation();
    const colorOption = e.target.closest(".color-option");
    if (colorOption) {
      const newColor = colorOption.dataset.color;
      setGroupColor(group, newColor);
      colorPalette.classList.remove("visible");
    }
  });

  customColorInput.addEventListener("input", (e) => {
    setGroupColor(group, e.target.value);
  });

  customColorInput.addEventListener("change", () => {
    colorPalette.classList.remove("visible");
  });

  header.addEventListener("click", (e) => {
    if (
      e.target.tagName !== "BUTTON" &&
      !e.target.closest(".color-picker-wrapper") &&
      !e.target.classList.contains("title-text") &&
      !e.target.classList.contains("title-input")
    ) {
      e.stopPropagation();
      handleItemClick.call(group, e);
    }
  });

  header.addEventListener("mousedown", (e) => {
    if (
      e.target.tagName !== "BUTTON" &&
      e.target.tagName !== "INPUT" &&
      !e.target.closest(".color-picker-wrapper") &&
      !e.target.classList.contains("title-text")
    ) {
      group.draggable = true;
    }
  });

  content.addEventListener("mousedown", (e) => {
    if (e.target === content || e.target.classList.contains("drop-zone")) {
      group.draggable = false;
    }
  });

  group.addEventListener("dragstart", handleGroupDragStart);
  group.addEventListener("dragend", handleDragEnd);

  content.addEventListener("dragover", handleGroupContentDragOver);
  content.addEventListener("dragleave", handleGroupContentDragLeave);
  content.addEventListener("drop", handleGroupContentDrop);

  setTimeout(() => updateGroupCount(group), 0);

  return group;
}

function setGroupColor(group, color) {
  group.style.setProperty("--group-color", color);

  const colorPickerBtn = group.querySelector(".color-picker-btn");
  colorPickerBtn.style.background = color;

  const customColorInput = group.querySelector(".custom-color-input");
  customColorInput.value = color;

  group.querySelectorAll(".color-option").forEach((opt) => {
    opt.classList.toggle("selected", opt.dataset.color === color);
  });
}

function startRenaming(group) {
  const titleText = group.querySelector(".title-text");
  const currentTitle = titleText.textContent;

  const input = document.createElement("input");
  input.type = "text";
  input.className = "title-input";
  input.value = currentTitle;

  titleText.replaceWith(input);
  input.focus();
  input.select();

  const finishRenaming = () => {
    const newTitle = input.value.trim() || currentTitle;
    const newTitleText = document.createElement("span");
    newTitleText.className = "title-text";
    newTitleText.title = "Double-click to rename";
    newTitleText.textContent = newTitle;

    newTitleText.addEventListener("dblclick", (e) => {
      e.stopPropagation();
      startRenaming(group);
    });

    input.replaceWith(newTitleText);
  };

  input.addEventListener("blur", finishRenaming);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      input.blur();
    }
    if (e.key === "Escape") {
      input.value = currentTitle;
      input.blur();
    }
  });

  input.addEventListener("mousedown", (e) => e.stopPropagation());
}

function renameGroup(button) {
  const group = button.closest(".group");
  startRenaming(group);
}

function createTabItem(tabId, tabData) {
  const item = document.createElement("div");
  item.className = "item";
  item.draggable = true;
  item.dataset.type = "item";
  item.dataset.tabId = tabId;

  const title = tabData.title || "Untitled";
  const url = tabData.url || "";
  const favicon = tabData.favIconUrl || "";

  const faviconHtml = favicon
    ? `<img class="favicon" src="${escapeHtml(favicon)}" onerror="this.style.display='none'" />`
    : `<span class="favicon">🌐</span>`;

  item.innerHTML = `
    <span class="drag-handle">⠿</span>
    ${faviconHtml}
    <div class="tab-info">
      <div class="tab-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
      <div class="tab-url" title="${escapeHtml(url)}">${escapeHtml(url)}</div>
    </div>
  `;

  item.addEventListener("click", handleItemClick);
  item.addEventListener("dragstart", handleItemDragStart);
  item.addEventListener("dragend", handleDragEnd);
  item.addEventListener("dragover", handleItemDragOver);
  item.addEventListener("dragleave", handleItemDragLeave);
  item.addEventListener("drop", handleItemDrop);

  return item;
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

/* ---------- Selection Logic ---------- */

function handleKeyDown(e) {
  if (e.key === "Escape") {
    clearSelection();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "a") {
    e.preventDefault();
    selectAllItems();
  }
}

function selectAllItems() {
  const list = document.getElementById("list");
  if (!list.classList.contains("visible")) return;

  const allItems = getAllSelectableItems();
  clearSelection();
  allItems.forEach((item) => addToSelection(item));
  if (allItems.length > 0) {
    lastClickedItem = allItems[0];
  }
  updateSelectionUI();
}

function handleItemClick(e) {
  e.stopPropagation();

  const item = e.currentTarget;
  const isCtrl = e.ctrlKey || e.metaKey;
  const isShift = e.shiftKey;

  if (isShift && lastClickedItem) {
    selectedItems.forEach((i) => i.classList.remove("selected"));
    selectedItems.clear();
    selectRange(lastClickedItem, item);
  } else if (isCtrl) {
    if (selectedItems.has(item)) {
      removeFromSelection(item);
    } else {
      addToSelection(item);
    }
    lastClickedItem = item;
  } else {
    clearSelection();
    lastClickedItem = item;
  }

  updateSelectionUI();
}

function addToSelection(item) {
  selectedItems.add(item);
  item.classList.add("selected");
}

function removeFromSelection(item) {
  selectedItems.delete(item);
  item.classList.remove("selected");
}

function clearSelection() {
  selectedItems.forEach((item) => item.classList.remove("selected"));
  selectedItems.clear();
  lastClickedItem = null;
  updateSelectionUI();
}

function selectRange(fromItem, toItem) {
  const allItems = getAllSelectableItems();
  const fromIndex = allItems.indexOf(fromItem);
  const toIndex = allItems.indexOf(toItem);

  if (fromIndex === -1 || toIndex === -1) return;

  const start = Math.min(fromIndex, toIndex);
  const end = Math.max(fromIndex, toIndex);

  for (let i = start; i <= end; i++) {
    addToSelection(allItems[i]);
  }
}

function getAllSelectableItems() {
  const items = [];
  const list = document.getElementById("list");

  function traverse(container) {
    Array.from(container.children).forEach((child) => {
      if (child.classList.contains("drop-zone")) return;
      if (child.classList.contains("item")) {
        items.push(child);
      } else if (child.classList.contains("group")) {
        items.push(child);
        const content = child.querySelector(":scope > .group-content");
        if (content) traverse(content);
      }
    });
  }

  traverse(list);
  return items;
}

function updateSelectionUI() {
  const count = selectedItems.size;
  const info = document.getElementById("selectionInfo");
  const clearBtn = document.getElementById("clearSelectionBtn");
  const groupBtn = document.getElementById("groupSelectedBtn");

  if (count > 0) {
    info.textContent = `${count} item${count > 1 ? "s" : ""} selected`;
    info.classList.add("visible");
    clearBtn.disabled = false;
    if (groupBtn) groupBtn.disabled = count < 2;
  } else {
    info.classList.remove("visible");
    clearBtn.disabled = true;
    if (groupBtn) groupBtn.disabled = true;
  }
}

/* ---------- Get Dragged Items ---------- */

function getDraggedItemsInOrder() {
  if (selectedItems.has(draggedElement)) {
    const allItems = getAllSelectableItems();
    return allItems.filter((item) => selectedItems.has(item));
  }
  return [draggedElement];
}

/* ---------- Animations ---------- */

function triggerDropAnimation(element) {
  element.classList.remove("dropped", "grouped");
  void element.offsetWidth;
  element.classList.add("dropped");
  element.addEventListener(
    "animationend",
    () => element.classList.remove("dropped"),
    { once: true }
  );
}

function triggerGroupedAnimation(element) {
  element.classList.remove("dropped", "grouped");
  void element.offsetWidth;
  element.classList.add("grouped");
  element.addEventListener(
    "animationend",
    () => element.classList.remove("grouped"),
    { once: true }
  );
}

/* ---------- Drag Handlers ---------- */

function handleItemDragStart(e) {
  e.stopPropagation();

  draggedElement = this;
  draggedItems = getDraggedItemsInOrder();

  draggedItems.forEach((item) => item.classList.add("dragging"));

  if (draggedItems.length > 1) {
    this.classList.add("multi-drag");
    this.dataset.dragCount = draggedItems.length;
  }

  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "");

  setTimeout(() => {
    document.querySelectorAll(".drop-zone").forEach((zone) => {
      zone.classList.add("active");
    });
  }, 0);
}

function handleGroupDragStart(e) {
  e.stopPropagation();

  draggedElement = this;
  draggedItems = getDraggedItemsInOrder();

  draggedItems.forEach((item) => item.classList.add("dragging"));

  if (draggedItems.length > 1) {
    this.classList.add("multi-drag");
    this.dataset.dragCount = draggedItems.length;
  }

  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", "");

  setTimeout(() => {
    document.querySelectorAll(".drop-zone").forEach((zone) => {
      zone.classList.add("active");
    });
  }, 0);
}

function handleDragEnd() {
  this.classList.remove("dragging", "multi-drag");
  delete this.dataset.dragCount;

  draggedItems.forEach((item) => {
    item.classList.remove("dragging", "multi-drag");
    delete item.dataset.dragCount;
  });

  draggedElement = null;
  draggedItems = [];

  document.querySelectorAll(".group").forEach((g) => (g.draggable = true));

  document.querySelectorAll(".drop-zone").forEach((zone) => {
    zone.classList.remove("active", "drag-over");
  });
  document.querySelectorAll(".group-content").forEach((content) => {
    content.classList.remove("drag-over");
  });

  cleanupEmptyGroups();
  updateDropZones();
  updateAllGroupCounts();
}

/* ---------- Item Drag Over/Drop ---------- */

function handleItemDragOver(e) {
  e.preventDefault();
  e.stopPropagation();

  if (
    !draggedElement ||
    draggedElement === this ||
    draggedItems.includes(this)
  ) {
    return;
  }

  this.style.boxShadow = "0 0 0 2px #7ec8e3";
  this.style.transform = "scale(1.02)";
}

function handleItemDragLeave(e) {
  e.stopPropagation();
  this.style.boxShadow = "";
  this.style.transform = "";
}

function handleItemDrop(e) {
  e.preventDefault();
  e.stopPropagation();

  this.style.boxShadow = "";
  this.style.transform = "";

  if (!draggedElement || draggedElement === this) return;
  if (draggedItems.includes(this)) return;

  for (const item of draggedItems) {
    if (item.contains(this)) return;
  }

  const newGroup = createGroup(`📁 Group ${++groupCounter}`);
  const content = newGroup.querySelector(".group-content");

  this.parentNode.insertBefore(newGroup, this);

  content.appendChild(this);
  removeFromSelection(this);
  triggerGroupedAnimation(this);

  draggedItems.forEach((item) => {
    content.appendChild(item);
    removeFromSelection(item);
    triggerGroupedAnimation(item);
  });

  triggerDropAnimation(newGroup);
  updateGroupCount(newGroup);
  updateDropZones();
  updateSelectionUI();
}

/* ---------- Group Content Drag Over/Drop ---------- */

function handleGroupContentDragOver(e) {
  e.preventDefault();
  e.stopPropagation();

  if (!draggedElement) return;

  const group = this.closest(".group");
  for (const item of draggedItems) {
    if (item === group || item.contains(this)) return;
  }

  this.classList.add("drag-over");
}

function handleGroupContentDragLeave(e) {
  e.stopPropagation();
  if (!this.contains(e.relatedTarget)) {
    this.classList.remove("drag-over");
  }
}

function handleGroupContentDrop(e) {
  e.preventDefault();
  e.stopPropagation();

  this.classList.remove("drag-over");

  if (!draggedElement) return;

  const group = this.closest(".group");

  for (const item of draggedItems) {
    if (item === group || item.contains(this)) return;
  }

  draggedItems.forEach((item) => {
    this.appendChild(item);
    triggerDropAnimation(item);
  });

  updateGroupCount(group);
  updateDropZones();
}

/* ---------- Drop Zones ---------- */

function handleDropZoneDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  this.classList.add("drag-over");
}

function handleDropZoneDragLeave(e) {
  e.stopPropagation();
  this.classList.remove("drag-over");
}

function handleDropZoneDrop(e) {
  e.preventDefault();
  e.stopPropagation();

  this.classList.remove("drag-over");

  if (!draggedElement) return;

  const parent = this.parentNode;

  for (const item of draggedItems) {
    if (item.contains(parent)) return;
  }

  let insertPoint = this.nextSibling;
  draggedItems.forEach((item) => {
    parent.insertBefore(item, insertPoint);
    triggerDropAnimation(item);
  });

  updateDropZones();
}

/* ---------- Drop Zone Management ---------- */

function updateDropZones() {
  document.querySelectorAll(".drop-zone").forEach((z) => z.remove());

  const list = document.getElementById("list");
  if (list.classList.contains("visible")) {
    addDropZonesToContainer(list);
  }

  document.querySelectorAll(".group-content").forEach((content) => {
    addDropZonesToContainer(content);
  });
}

function addDropZonesToContainer(container) {
  const children = Array.from(container.children).filter(
    (c) => !c.classList.contains("drop-zone")
  );

  const firstZone = createDropZone();
  container.insertBefore(firstZone, container.firstChild);

  children.forEach((child) => {
    const zone = createDropZone();
    child.after(zone);
  });
}

function createDropZone() {
  const zone = document.createElement("div");
  zone.className = "drop-zone";
  zone.addEventListener("dragover", handleDropZoneDragOver);
  zone.addEventListener("dragleave", handleDropZoneDragLeave);
  zone.addEventListener("drop", handleDropZoneDrop);
  return zone;
}

/* ---------- Group Utilities ---------- */

function updateGroupCount(group) {
  if (!group) return;
  const content = group.querySelector(":scope > .group-content");
  if (!content) return;

  const items = content.querySelectorAll(":scope > .item, :scope > .group");
  const countEl = group.querySelector(":scope > .group-header .tab-count");

  if (countEl) {
    const count = items.length;
    countEl.textContent = `${count} item${count !== 1 ? "s" : ""}`;
  }
}

function updateAllGroupCounts() {
  document.querySelectorAll(".group").forEach((group) => {
    updateGroupCount(group);
  });
}

function cleanupEmptyGroups() {
  let cleaned = false;

  document.querySelectorAll(".group").forEach((group) => {
    const content = group.querySelector(":scope > .group-content");
    const items = content.querySelectorAll(":scope > .item, :scope > .group");

    if (items.length === 0) {
      removeFromSelection(group);
      group.remove();
      cleaned = true;
    }
  });

  if (cleaned) {
    updateSelectionUI();
  }
}

/* ---------- Toolbar Actions ---------- */

function toggleGroup(button) {
  const group = button.closest(".group");
  const content = group.querySelector(":scope > .group-content");
  const isCollapsed = content.classList.toggle("collapsed");
  button.textContent = isCollapsed ? "▶" : "▼";
}

function collapseAll() {
  document.querySelectorAll(".group").forEach((group) => {
    const content = group.querySelector(":scope > .group-content");
    const button = group.querySelector(
      ":scope > .group-header .group-actions button[title='Toggle']"
    );
    content.classList.add("collapsed");
    if (button) button.textContent = "▶";
  });
}

function expandAll() {
  document.querySelectorAll(".group").forEach((group) => {
    const content = group.querySelector(":scope > .group-content");
    const button = group.querySelector(
      ":scope > .group-header .group-actions button[title='Toggle']"
    );
    content.classList.remove("collapsed");
    if (button) button.textContent = "▼";
  });
}

function ungroupAll(button) {
  const group = button.closest(".group");
  const content = group.querySelector(":scope > .group-content");
  const parent = group.parentNode;

  const items = Array.from(content.children).filter(
    (c) => !c.classList.contains("drop-zone")
  );

  items.forEach((item) => {
    parent.insertBefore(item, group);
    triggerDropAnimation(item);
  });

  removeFromSelection(group);
  group.remove();

  updateDropZones();
  updateSelectionUI();
}

function groupSelected() {
  if (selectedItems.size < 2) return;

  const allItems = getAllSelectableItems();
  const selectedInOrder = allItems.filter((item) => selectedItems.has(item));

  if (selectedInOrder.length < 2) return;

  const firstItem = selectedInOrder[0];
  const newGroup = createGroup(`📁 Group ${++groupCounter}`);
  const content = newGroup.querySelector(".group-content");

  firstItem.parentNode.insertBefore(newGroup, firstItem);

  selectedInOrder.forEach((item) => {
    content.appendChild(item);
    removeFromSelection(item);
    triggerGroupedAnimation(item);
  });

  triggerDropAnimation(newGroup);
  updateGroupCount(newGroup);
  clearSelection();
  updateDropZones();
}

function addNewGroup() {
  const list = document.getElementById("list");
  if (!list.classList.contains("visible")) return;

  const newGroup = createGroup(`📁 Group ${++groupCounter}`);
  list.appendChild(newGroup);
  triggerDropAnimation(newGroup);
  updateDropZones();
}

/* ---------- Init ---------- */
init();