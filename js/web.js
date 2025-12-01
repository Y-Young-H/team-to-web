// =========================
// 1. Firebase 초기화
// =========================
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  doc,
  query,
  orderBy,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

// TODO: 여기를 네 Firebase 콘솔에서 복사한 값으로 교체하기!
const firebaseConfig = {
    apiKey: "AIzaSyAs-NAzpa5ZH3izx1ytShQy3iVi-jYjZaU",
    authDomain: "team-to-web.firebaseapp.com",
    projectId: "team-to-web",
    storageBucket: "team-to-web.firebasestorage.app",
    messagingSenderId: "773960530524",
    appId: "1:773960530524:web:4b76a42a9bc4db975e4499"
  };

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Firestore 컬렉션 참조
const todosColRef = collection(db, "todos");

// =========================
// 2. 브라우저 쪽 상태 & DOM
// =========================
let todos = []; // Firestore에서 받아온 데이터가 여기 들어감

// DOM 요소 가져오기
const todoListEl = document.getElementById("todoList");
const todoForm = document.getElementById("todoForm");
const titleInput = document.getElementById("titleInput");
const assigneeInput = document.getElementById("assigneeInput");
const dueDateInput = document.getElementById("dueDateInput");
const statusInput = document.getElementById("statusInput");
const priorityInput = document.getElementById("priorityInput");
const statusFilter = document.getElementById("statusFilter");
const assigneeFilter = document.getElementById("assigneeFilter");
const todoCountEl = document.getElementById("todoCount");

// =========================
// 3. 헬퍼 함수들
// =========================

// 상태 텍스트 변환
function statusLabel(status) {
  if (status === "todo") return "할 일";
  if (status === "in_progress") return "진행중";
  if (status === "done") return "완료";
  return status;
}

// 우선순위 텍스트 변환
function priorityLabel(priority) {
  if (priority === "high") return "높음";
  if (priority === "low") return "낮음";
  return "보통";
}

// 마감일 상태 계산 (오늘/지남/기타)
function getDueStatus(dueDateStr) {
  if (!dueDateStr) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const due = new Date(dueDateStr);
  due.setHours(0, 0, 0, 0);

  if (due.getTime() === today.getTime()) return "today";
  if (due.getTime() < today.getTime()) return "overdue";
  return null;
}

// 담당자 필터 옵션 갱신
function updateAssigneeFilterOptions() {
  const current = assigneeFilter.value;

  assigneeFilter.innerHTML = `<option value="all">전체</option>`;

  const names = Array.from(new Set(todos.map((t) => t.assignee))).sort();

  names.forEach((name) => {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    assigneeFilter.appendChild(option);
  });

  if (Array.from(assigneeFilter.options).some((opt) => opt.value === current)) {
    assigneeFilter.value = current;
  }
}

// To-Do 리스트 렌더링
function renderTodos() {
  todoListEl.innerHTML = "";

  const statusValue = statusFilter.value;
  const assigneeValue = assigneeFilter.value;

  const filtered = todos.filter((todo) => {
    const matchStatus =
      statusValue === "all" || todo.status === statusValue;
    const matchAssignee =
      assigneeValue === "all" || todo.assignee === assigneeValue;
    return matchStatus && matchAssignee;
  });

  const total = filtered.length;
  const todoCount = filtered.filter((t) => t.status === "todo").length;
  const inProgressCount = filtered.filter((t) => t.status === "in_progress").length;
  const doneCount = filtered.filter((t) => t.status === "done").length;

  todoCountEl.textContent = `(전체 ${total}개 · 할 일 ${todoCount} · 진행중 ${inProgressCount} · 완료 ${doneCount})`;

  if (filtered.length === 0) {
    const li = document.createElement("li");
    li.className = "todo-item";
    li.textContent = "조건에 해당하는 할 일이 없습니다.";
    todoListEl.appendChild(li);
    return;
  }

  filtered.forEach((todo) => {
    const li = document.createElement("li");
    li.className = "todo-item";
    if (todo.status === "done") {
      li.classList.add("done");
    }

    const dueStatus = getDueStatus(todo.dueDate);
    let dueBadgeHtml = "";

    if (dueStatus === "today") {
      dueBadgeHtml = `<span class="due-badge due-today">오늘 마감</span>`;
    } else if (dueStatus === "overdue") {
      dueBadgeHtml = `<span class="due-badge due-overdue">기한 지남</span>`;
    }

    li.innerHTML = `
  <div class="todo-header">
    <span class="badge badge-${todo.status}">${statusLabel(todo.status)}</span>
    <span class="todo-title">${todo.title}</span>
    <span class="badge priority-badge priority-${todo.priority || "medium"}">
      ${priorityLabel(todo.priority)}
    </span>
  </div>

  <div class="todo-meta">
    <div class="meta-row">
      <span class="meta-label">담당</span>
      <span class="meta-value">${todo.assignee}</span>
    </div>
    <div class="meta-row">
      <span class="meta-label">마감일</span>
      <span class="meta-value">${todo.dueDate || "-"}</span>
      ${dueBadgeHtml}
    </div>
  </div>

  <div class="todo-actions">
    <button class="btn secondary" data-action="toggle" data-id="${todo.id}">
      상태 변경
    </button>
    <button class="btn secondary" data-action="delete" data-id="${todo.id}">
      삭제
    </button>
  </div>
`;


    todoListEl.appendChild(li);
  });
}

// 상태 순환 (todo -> in_progress -> done -> todo)
function nextStatus(current) {
  if (current === "todo") return "in_progress";
  if (current === "in_progress") return "done";
  if (current === "done") return "todo";
  return "todo";
}

// =========================
// 4. Firestore 실시간 읽기
// =========================

// createdAt 기준 최신순 정렬
const todosQuery = query(todosColRef, orderBy("createdAt", "desc"));

onSnapshot(todosQuery, (snapshot) => {
  todos = snapshot.docs.map((docSnap) => ({
    id: docSnap.id,
    ...docSnap.data(),
  }));
  updateAssigneeFilterOptions();
  renderTodos();
});

// =========================
// 5. 이벤트 핸들러
// =========================

// 리스트 영역: 상태 변경 / 삭제
todoListEl.addEventListener("click", async (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const action = button.dataset.action;
  const id = button.dataset.id;
  const todo = todos.find((t) => t.id === id);
  if (!todo) return;

  const todoRef = doc(db, "todos", id);

  if (action === "toggle") {
    const newStatus = nextStatus(todo.status);
    await updateDoc(todoRef, { status: newStatus });
    // onSnapshot이 알아서 다시 렌더링해 줌
  }

  if (action === "delete") {
    await deleteDoc(todoRef);
    // onSnapshot이 알아서 다시 렌더링해 줌
  }
});

// 새 To-Do 추가
todoForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const title = titleInput.value.trim();
  const assignee = assigneeInput.value.trim();
  const dueDate = dueDateInput.value;
  const status = statusInput.value;
  const priority = priorityInput.value;

  if (!title || !assignee) {
    alert("제목과 담당자를 입력해주세요.");
    return;
  }

  await addDoc(todosColRef, {
    title,
    assignee,
    status,
    priority,
    dueDate,
    createdAt: serverTimestamp(),
  });

  todoForm.reset();
  statusInput.value = "todo";
  priorityInput.value = "medium";
});

// 필터 변경 시 다시 렌더링
statusFilter.addEventListener("change", renderTodos);
assigneeFilter.addEventListener("change", renderTodos);
