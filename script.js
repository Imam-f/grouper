let itemCounter = 0;
let groupCounter = 0;
let draggedElement = null;
let draggedItems = []; // All items being dragged

// Selection state
let selectedItems = new Set();
let lastClickedItem = null;

function init() {
  const list = document.getElementById("list");
  for (let i = 0; i < 6; i++) {
    list.appendChild(createItem(`Item ${++itemCounter}`));
  }
  updateDropZones();

  document.addEventListener("keydown", handleKeyDown);

  document.getElementById("list").addEventListener("click", (e) => {
    if (e.target.id === "list" || e.target.classList.contains("drop-zone")) {
      clearSelection();
    }
  });
}

/* ---------- Selection Logic ---------- */

function handleKeyDown(e) {
  if (e.key === "Escape") {
    clearSelection();
  }
  if ((e.ctrlKey || e.metaKey) && e.key === "a") {
    e.preventDefault();
    selectAllRootItems();
  }
}

function selectAllRootItems() {
  const list = document.getElementById("list");
  const rootItems = Array.from(list.children).filter(
    (el) => el.classList.contains("item") || el.classList.contains("group")
  );
  clearSelection();
  rootItems.forEach((item) => addToSelection(item));
  if (rootItems.length > 0) {
    lastClickedItem = rootItems[0];
  }
  updateSelectionUI();
}

function handleItemClick(e) {
  e.stopPropagation();

  const item = e.currentTarget;
  const isCtrl = e.ctrlKey || e.metaKey;
  const isShift = e.shiftKey;

  if (isShift) {
    selectedItems.forEach((i) => i.classList.remove("selected"));
    selectedItems.clear();

    if (lastClickedItem) {
      selectRange(lastClickedItem, item);
    } else {
      addToSelection(item);
      lastClickedItem = item;
    }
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

  normalizeSelectionLevels();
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
      if (child.classList.contains("item")) {
        items.push(child);
      } else if (child.classList.contains("group")) {
        items.push(child);
        const content = child.querySelector(".group-content");
        if (content) traverse(content);
      }
    });
  }

  traverse(list);
  return items;
}

/* ---------- Level Normalization ---------- */

function getItemDepth(element) {
  let depth = 0;
  let parent = element.parentElement;
  while (parent && !parent.classList.contains("list")) {
    if (parent.classList.contains("group-content")) {
      depth++;
    }
    parent = parent.parentElement;
  }
  return depth;
}

function getAncestorAtDepth(element, targetDepth) {
  let currentDepth = getItemDepth(element);
  let current = element;

  while (currentDepth > targetDepth && current) {
    const groupContent = current.closest(".group-content");
    if (groupContent) {
      current = groupContent.closest(".group");
      currentDepth--;
    } else {
      break;
    }
  }
  return current;
}

function normalizeSelectionLevels() {
  if (selectedItems.size <= 1) return;

  let minDepth = Infinity;
  selectedItems.forEach((item) => {
    const depth = getItemDepth(item);
    if (depth < minDepth) minDepth = depth;
  });

  const newSelection = new Set();
  selectedItems.forEach((item) => {
    const ancestor = getAncestorAtDepth(item, minDepth);
    if (ancestor) newSelection.add(ancestor);
  });

  selectedItems.forEach((item) => item.classList.remove("selected"));
  selectedItems = newSelection;
  selectedItems.forEach((item) => item.classList.add("selected"));
}

function updateSelectionUI() {
  const count = selectedItems.size;
  const info = document.getElementById("selectionInfo");
  const groupBtn = document.getElementById("groupSelectedBtn");
  const clearBtn = document.getElementById("clearSelectionBtn");

  if (count > 0) {
    info.textContent = `${count} item${count > 1 ? "s" : ""} selected`;
    info.classList.add("visible");
    clearBtn.disabled = false;
    groupBtn.disabled = count < 2;
  } else {
    info.classList.remove("visible");
    groupBtn.disabled = true;
    clearBtn.disabled = true;
  }
}

/* ---------- Get Dragged Items ---------- */

function getDraggedItemsInOrder() {
  // If dragged item is part of selection, drag all selected items
  // Otherwise, drag only the single item
  if (selectedItems.has(draggedElement)) {
    const allItems = getAllSelectableItems();
    return allItems.filter((item) => selectedItems.has(item));
  }
  return [draggedElement];
}

/* ---------- Create Elements ---------- */

function createItem(text) {
  const item = document.createElement("div");
  item.className = "item";
  item.draggable = true;
  item.dataset.type = "item";
  item.innerHTML = `
    <span class="drag-handle">⠿</span>
    <span class="item-text">${text}</span>
  `;

  item.addEventListener("click", handleItemClick);
  item.addEventListener("dragstart", handleItemDragStart);
  item.addEventListener("dragend", handleDragEnd);
  item.addEventListener("dragover", handleItemDragOver);
  item.addEventListener("dragleave", handleItemDragLeave);
  item.addEventListener("drop", handleItemDrop);

  return item;
}

function createGroup(title) {
  const group = document.createElement("div");
  group.className = "group";
  group.dataset.type = "group";
  group.draggable = true;

  group.innerHTML = `
    <div class="group-header">
      <span class="group-title">${title}</span>
      <div class="group-actions">
        <button onclick="ungroupAll(this)">Ungroup All</button>
      </div>
    </div>
    <div class="group-content"></div>
  `;

  const header = group.querySelector(".group-header");
  const content = group.querySelector(".group-content");

  header.addEventListener("click", (e) => {
    e.stopPropagation();
    handleItemClick.call(group, e);
  });

  header.addEventListener("mousedown", () => (group.draggable = true));
  content.addEventListener("mousedown", () => (group.draggable = false));

  group.addEventListener("dragstart", handleGroupDragStart);
  group.addEventListener("dragend", handleDragEnd);

  content.addEventListener("dragover", handleGroupDragOver);
  content.addEventListener("dragleave", handleGroupDragLeave);
  content.addEventListener("drop", handleGroupDrop);

  return group;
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
  draggedElement = this;
  draggedItems = getDraggedItemsInOrder();

  e.stopPropagation();

  // Mark all dragged items
  draggedItems.forEach((item) => item.classList.add("dragging"));

  // Show count badge if multiple items
  if (draggedItems.length > 1) {
    this.classList.add("multi-drag");
    this.dataset.dragCount = draggedItems.length;
  }

  e.dataTransfer.effectAllowed = "move";

  document.querySelectorAll(".group").forEach((g) => (g.draggable = false));

  setTimeout(() => {
    document.querySelectorAll(".drop-zone").forEach((zone) => {
      zone.classList.add("active");
    });
  }, 0);
}

function handleGroupDragStart(e) {
  draggedElement = this;
  draggedItems = getDraggedItemsInOrder();

  // Mark all dragged items
  draggedItems.forEach((item) => item.classList.add("dragging"));

  // Show count badge if multiple items
  if (draggedItems.length > 1) {
    this.classList.add("multi-drag");
    this.dataset.dragCount = draggedItems.length;
  }

  e.dataTransfer.effectAllowed = "move";

  setTimeout(() => {
    document.querySelectorAll(".drop-zone").forEach((zone) => {
      zone.classList.add("active");
    });
  }, 0);
}

function handleDragEnd() {
  // Clean up multi-drag badge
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
}

/* ---------- Item Drop Behavior ---------- */

function handleItemDragOver(e) {
  e.preventDefault();
  if (draggedElement && draggedElement !== this && !draggedItems.includes(this)) {
    this.style.boxShadow = "0 0 0 2px #7ec8e3";
    this.style.transform = "scale(1.02)";
  }
}

function handleItemDragLeave() {
  this.style.boxShadow = "";
  this.style.transform = "";
}

function handleItemDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  this.style.boxShadow = "";
  this.style.transform = "";

  if (!draggedElement || draggedElement === this) return;
  if (this.contains(draggedElement)) return;
  if (draggedItems.includes(this)) return;

  // Create a new group with target + all dragged items
  const group = createGroup(`Group ${++groupCounter}`);
  const content = group.querySelector(".group-content");

  this.parentNode.insertBefore(group, this);
  content.appendChild(this);

  // Add all dragged items to the group
  draggedItems.forEach((item) => {
    content.appendChild(item);
    removeFromSelection(item);
    triggerGroupedAnimation(item);
  });

  removeFromSelection(this);
  triggerGroupedAnimation(this);
  triggerDropAnimation(group);

  updateDropZones();
  updateSelectionUI();
}

/* ---------- Group Drop Behavior ---------- */

function handleGroupDragOver(e) {
  e.preventDefault();
  if (!draggedElement) return;
  this.classList.add("drag-over");
}

function handleGroupDragLeave(e) {
  if (!this.contains(e.relatedTarget)) {
    this.classList.remove("drag-over");
  }
}

function handleGroupDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  this.classList.remove("drag-over");

  const content = this;
  if (!draggedElement) return;

  // Check if any dragged item contains this content
  for (const item of draggedItems) {
    if (item.contains(content)) return;
  }

  // If reordering within same container
  if (content.contains(draggedElement)) {
    reorderWithinContainer(content, e.clientY);
  } else {
    // Move all dragged items into the group
    draggedItems.forEach((item) => {
      content.appendChild(item);
      triggerDropAnimation(item);
    });
  }

  updateDropZones();
}

/* ---------- Drop Zones ---------- */

function handleDropZoneDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  this.classList.add("drag-over");
}

function handleDropZoneDragLeave() {
  this.classList.remove("drag-over");
}

function handleDropZoneDrop(e) {
  e.preventDefault();
  e.stopPropagation();
  this.classList.remove("drag-over");
  if (!draggedElement) return;

  const parent = this.parentNode;

  // Check if any dragged item contains the parent
  for (const item of draggedItems) {
    if (item.contains(parent)) return;
  }

  // Insert all dragged items at drop position
  let insertPoint = this.nextSibling;
  draggedItems.forEach((item) => {
    parent.insertBefore(item, insertPoint);
    triggerDropAnimation(item);
  });

  updateDropZones();
}

/* ---------- Core Logic ---------- */

function reorderWithinContainer(container, dropY) {
  const children = Array.from(container.children).filter(
    (c) =>
      !c.classList.contains("drop-zone") && !draggedItems.includes(c)
  );

  let insertBefore = null;
  for (const child of children) {
    const rect = child.getBoundingClientRect();
    const mid = rect.top + rect.height / 2;
    if (dropY < mid) {
      insertBefore = child;
      break;
    }
  }

  // Move all dragged items
  draggedItems.forEach((item) => {
    if (insertBefore && !item.contains(insertBefore)) {
      container.insertBefore(item, insertBefore);
    } else {
      container.appendChild(item);
    }
    triggerDropAnimation(item);
  });
}

function updateDropZones() {
  document.querySelectorAll(".drop-zone").forEach((z) => z.remove());
  addDropZonesToContainer(document.getElementById("list"));
  document.querySelectorAll(".group-content").forEach((c) =>
    addDropZonesToContainer(c)
  );
}

function addDropZonesToContainer(container) {
  const children = Array.from(container.children).filter(
    (c) => !c.classList.contains("drop-zone")
  );
  const firstZone = createDropZone();
  container.insertBefore(firstZone, container.firstChild);
  children.forEach((ch) => {
    const zone = createDropZone();
    ch.after(zone);
  });
}

function createDropZone() {
  const z = document.createElement("div");
  z.className = "drop-zone";
  z.addEventListener("dragover", handleDropZoneDragOver);
  z.addEventListener("dragleave", handleDropZoneDragLeave);
  z.addEventListener("drop", handleDropZoneDrop);
  return z;
}

function cleanupEmptyGroups() {
  document.querySelectorAll(".group").forEach((group) => {
    const content = group.querySelector(".group-content");
    const items = content.querySelectorAll(".item, .group");
    if (items.length === 0) {
      removeFromSelection(group);
      group.remove();
    }
  });
  updateSelectionUI();
}

/* ---------- Toolbar Actions ---------- */

function ungroupAll(button) {
  const group = button.closest(".group");
  const content = group.querySelector(".group-content");
  const items = Array.from(content.children).filter(
    (c) => !c.classList.contains("drop-zone")
  );
  items.forEach((i) => {
    group.parentNode.insertBefore(i, group);
    triggerDropAnimation(i);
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
  const group = createGroup(`Group ${++groupCounter}`);
  const content = group.querySelector(".group-content");

  firstItem.parentNode.insertBefore(group, firstItem);

  selectedInOrder.forEach((item) => {
    content.appendChild(item);
    removeFromSelection(item);
    triggerGroupedAnimation(item);
  });

  triggerDropAnimation(group);
  clearSelection();
  updateDropZones();
}

function addItem() {
  const list = document.getElementById("list");
  const item = createItem(`Item ${++itemCounter}`);
  list.appendChild(item);
  triggerDropAnimation(item);
  updateDropZones();
}

function addGroup() {
  const list = document.getElementById("list");
  const group = createGroup(`Group ${++groupCounter}`);
  list.appendChild(group);
  triggerDropAnimation(group);
  updateDropZones();
}

/* ---------- Init ---------- */
init();