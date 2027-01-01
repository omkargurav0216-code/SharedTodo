import { useEffect, useMemo, useState } from "react";
import {
  Reorder,
  motion,
  AnimatePresence,
} from "motion/react";
import { supabase } from "../supabase";
import "./TodoList.css";

function getToday() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function TaskItem({
  todo,
  onToggle,
  onDelete,
  onEdit,
  onDueDate,
  onError,
}) {
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState(todo.title);
  const [saving, setSaving] = useState(false);

  const overdue =
    todo.due_date &&
    todo.due_date < getToday() &&
    !todo.is_completed;

  async function saveEdit() {
    const title = editTitle.trim();
    if (!title || saving) return;

    setSaving(true);

    const { error } = await supabase
      .from("tasks")
      .update({
        title,
        updated_at: new Date().toISOString(),
      })
      .eq("id", todo.id);

    setSaving(false);

    if (error) {
      onError(error.message);
      return;
    }

    setEditing(false);
    onEdit();
  }

  return (
    <Reorder.Item
      value={todo}
      id={todo.id}
      dragListener={!todo.is_completed}
      className={`app-task ${todo.is_completed ? "completed" : ""}`}
      whileDrag={{
        scale: 1.02,
        boxShadow: "0 12px 28px rgba(0,0,0,0.12)",
        zIndex: 10,
      }}
      layout
    >
      <button
        className={`app-check ${todo.is_completed ? "is-checked" : ""}`}
        onClick={() => onToggle(todo)}
        aria-label="Toggle task completion"
      >
        {todo.is_completed && "✓"}
      </button>

      <div className="app-task-content">
        {editing ? (
          <input
            className="app-edit-input"
            value={editTitle}
            autoFocus
            onChange={(e) => setEditTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") saveEdit();
              if (e.key === "Escape") {
                setEditing(false);
                setEditTitle(todo.title);
              }
            }}
          />
        ) : (
          <button
            className="app-task-title"
            onClick={() => onToggle(todo)}
            title="Click to mark as completed"
          >
            <span>{todo.title}</span>
            <span className="app-strike" />
          </button>
        )}

        <div className="app-task-meta">
          {todo.due_date && (
            <span className={`app-due ${overdue ? "overdue" : ""}`}>
              {overdue ? "Overdue · " : "Due · "}
              {new Date(todo.due_date + "T00:00:00").toLocaleDateString(
                undefined,
                { day: "numeric", month: "short", year: "numeric" }
              )}
            </span>
          )}

          <span>{todo.is_completed ? "Completed" : "Pending"}</span>
        </div>
      </div>

      <div className="app-task-actions">
        {editing ? (
          <>
            <button
              onClick={saveEdit}
              disabled={saving}
              aria-label="Save task"
            >
              {saving ? "…" : "✓"}
            </button>

            <button
              onClick={() => {
                setEditing(false);
                setEditTitle(todo.title);
              }}
              aria-label="Cancel editing"
            >
              ×
            </button>
          </>
        ) : (
          <>
            <button
              onClick={() => onDueDate(todo)}
              aria-label="Set due date"
              title="Set due date"
            >
              ◷
            </button>

            <button
              onClick={() => setEditing(true)}
              aria-label="Edit task"
              title="Edit task"
            >
              ✎
            </button>

            <button
              onClick={() => onDelete(todo)}
              aria-label="Delete task"
              title="Delete task"
            >
              ×
            </button>
          </>
        )}
      </div>

      {!todo.is_completed && (
        <span className="app-drag-handle" title="Drag to reorder">
          ⠿
        </span>
      )}
    </Reorder.Item>
  );
}

export default function TodoList({ user, onLogout }) {
  const [todos, setTodos] = useState([]);
  const [newTask, setNewTask] = useState("");
  const [newDueDate, setNewDueDate] = useState("");

  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [page, setPage] = useState("dashboard");
  const [modalOpen, setModalOpen] = useState(false);

  const [theme, setTheme] = useState(
    () => localStorage.getItem("todo-theme") || "light"
  );

  function notify(message) {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2500);
  }

  function showError(message) {
    setError(message);
    window.setTimeout(() => setError(""), 5000);
  }

  async function fetchTasks(showLoading = false) {
    if (showLoading) setLoading(true);

    const { data, error } = await supabase
      .from("tasks")
      .select("*")
      .order("position", { ascending: true })
      .order("created_at", { ascending: false });

    if (error) {
      showError(error.message);
    } else {
      setTodos(data || []);
    }

    setLoading(false);
  }

  useEffect(() => {
    fetchTasks(true);

    const channel = supabase
      .channel("shared-tasks")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "tasks",
        },
        () => fetchTasks()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.todoTheme = theme;
    localStorage.setItem("todo-theme", theme);

    return () => {
      delete document.documentElement.dataset.todoTheme;
    };
  }, [theme]);

  // Close the add-task modal with Escape.
  useEffect(() => {
    function handleEscape(event) {
      if (event.key === "Escape") setModalOpen(false);
    }

    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, []);

  async function addTask(e) {
    e.preventDefault();

    const title = newTask.trim();
    if (!title || adding) return;

    setAdding(true);
    setError("");

    const minPosition = todos.length
      ? Math.min(...todos.map((t) => Number(t.position) || 0))
      : 0;

    const { error } = await supabase.from("tasks").insert({
      title,
      created_by: user.id,
      position: minPosition - 1,
      due_date: newDueDate || null,
    });

    setAdding(false);

    if (error) {
      showError(error.message);
      return;
    }

    setNewTask("");
    setNewDueDate("");
    setModalOpen(false);
    setPage("tasks");

    notify("Task added successfully");
    fetchTasks();
  }

  async function toggleTodo(todo) {
    const { error } = await supabase
      .from("tasks")
      .update({
        is_completed: !todo.is_completed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", todo.id);

    if (error) {
      showError(error.message);
      return;
    }

    notify(
      todo.is_completed ? "Task moved to active" : "Task completed"
    );

    fetchTasks();
  }

  async function deleteTodo(todo) {
    if (!window.confirm(`Delete "${todo.title}"?`)) return;

    const { error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", todo.id);

    if (error) {
      showError(error.message);
      return;
    }

    notify("Task deleted");
    fetchTasks();
  }

  async function changeDueDate(todo) {
    const selected = window.prompt(
      "Enter due date (YYYY-MM-DD), or leave empty to remove it:",
      todo.due_date || ""
    );

    if (selected === null) return;

    const date = selected.trim();

    if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      showError("Please use YYYY-MM-DD format");
      return;
    }

    if (date) {
      const parsed = new Date(date + "T00:00:00");

      if (Number.isNaN(parsed.getTime())) {
        showError("Invalid date");
        return;
      }
    }

    const { error } = await supabase
      .from("tasks")
      .update({
        due_date: date || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", todo.id);

    if (error) {
      showError(error.message);
      return;
    }

    notify("Due date updated");
    fetchTasks();
  }

  async function handleReorder(nextActive) {
    const completed = todos.filter((t) => t.is_completed);

    setTodos([...nextActive, ...completed]);

    const updates = await Promise.all(
      nextActive.map((task, index) =>
        supabase
          .from("tasks")
          .update({ position: index + 1 })
          .eq("id", task.id)
      )
    );

    const failed = updates.find((result) => result.error);

    if (failed) {
      showError(failed.error.message);
      fetchTasks();
    }
  }

  const activeTasks = useMemo(
    () => todos.filter((t) => !t.is_completed),
    [todos]
  );

  const completedTasks = useMemo(
    () => todos.filter((t) => t.is_completed),
    [todos]
  );

  const totalCount = todos.length;
  const pendingCount = activeTasks.length;
  const completedCount = completedTasks.length;

  const progress = totalCount
    ? Math.round((completedCount / totalCount) * 100)
    : 0;

  const searchResults = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return todos;

    return todos.filter((task) =>
      task.title.toLowerCase().includes(query)
    );
  }, [todos, search]);

  const recentTasks = searchResults.slice(0, 5);

  return (
    <main className="app-shell">
      <div className="app-layout">

        {/* Desktop sidebar */}
        <aside className="app-sidebar">
          <div className="app-brand">
            <span className="app-brand-mark">✓</span>
            <span>Taskspace</span>
          </div>

          <p className="app-nav-label">WORKSPACE</p>

          <nav className="app-side-nav">
            <button
              className={page === "dashboard" ? "active" : ""}
              onClick={() => setPage("dashboard")}
            >
              <span>⌂</span>
              Dashboard
            </button>

            <button
              className="app-side-add"
              onClick={() => setModalOpen(true)}
            >
              <span>＋</span>
              Add task
            </button>

            <button
              className={page === "tasks" ? "active" : ""}
              onClick={() => setPage("tasks")}
            >
              <span>☷</span>
              Tasks
              <small>{pendingCount}</small>
            </button>
          </nav>

          <div className="app-sidebar-bottom">
            <button
              className="app-sidebar-theme"
              onClick={() =>
                setTheme(theme === "light" ? "dark" : "light")
              }
            >
              <span>{theme === "light" ? "☾" : "☀"}</span>
              {theme === "light" ? "Dark mode" : "Light mode"}
            </button>

            <button className="app-sidebar-logout" onClick={onLogout}>
              <span>↗</span>
              Sign out
            </button>
          </div>
        </aside>

        {/* Main content */}
        <section className="app-main">
          <header className="app-topbar">
            <div>
              <p className="app-eyebrow">MOP-TODO</p>
              <h1>
                {page === "dashboard" ? "Dashboard" : "Tasks"}
                <span>.</span>
              </h1>
              <p className="app-welcome">
                Welcome, {user.email?.split("@")[0]}
              </p>
            </div>

            <div className="app-header-actions">
              <button
                className="app-theme-button"
                onClick={() =>
                  setTheme(theme === "light" ? "dark" : "light")
                }
                title="Toggle theme"
                aria-label="Toggle theme"
              >
                {theme === "light" ? "☾" : "☀"}
              </button>

              <button className="app-logout" onClick={onLogout}>
                Sign out
              </button>
            </div>
          </header>

          {error && (
            <div className="app-message app-error" role="alert">
              {error}
            </div>
          )}

          <AnimatePresence>
            {notice && (
              <motion.div
                className="app-message app-success"
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
              >
                {notice}
              </motion.div>
            )}
          </AnimatePresence>

          {loading ? (
            <div className="app-loading">
              <div className="app-loader" />
              <p>Loading your shared workspace...</p>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {page === "dashboard" ? (
                <motion.div
                  key="dashboard"
                  className="app-page"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  {/* Dashboard KPIs */}
                  <section className="app-dashboard">
                    <div className="app-stat">
                      <span>Total tasks</span>
                      <strong>{totalCount}</strong>
                    </div>

                    <div className="app-stat">
                      <span>Pending</span>
                      <strong>{pendingCount}</strong>
                    </div>

                    <div className="app-stat">
                      <span>Completed</span>
                      <strong>{completedCount}</strong>
                    </div>

                    <div className="app-progress">
                      <div className="app-progress-heading">
                        <span>Overall progress</span>
                        <strong>{progress}%</strong>
                      </div>

                      <div className="app-progress-track">
                        <motion.div
                          className="app-progress-fill"
                          animate={{ width: `${progress}%` }}
                          transition={{ duration: 0.5 }}
                        />
                      </div>
                    </div>
                  </section>

                  {/* Search */}
                  <section className="app-dashboard-search">
                    <div className="app-section-heading">
                      <h2>Find a task</h2>
                    </div>

                    <div className="app-search-wrap">
                      <span>⌕</span>
                      <input
                        className="app-search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search your shared tasks..."
                      />
                      {search && (
                        <button onClick={() => setSearch("")}>
                          ×
                        </button>
                      )}
                    </div>
                  </section>

                  {/* Recent tasks preview */}
                  <section className="app-recent-section">
                    <div className="app-section-heading app-recent-heading">
                      <div>
                        <h2>
                          {search ? "Search results" : "Recent tasks"}
                        </h2>
                        <p>
                          {search
                            ? `${searchResults.length} matching tasks`
                            : "A quick look at your shared workspace"}
                        </p>
                      </div>

                      <button onClick={() => setPage("tasks")}>
                        View all <span>→</span>
                      </button>
                    </div>

                    {recentTasks.length === 0 ? (
                      <div className="app-empty app-dashboard-empty">
                        <span>⌕</span>
                        <h3>
                          {search
                            ? "No matching tasks"
                            : "Your workspace is clear"}
                        </h3>
                        <p>
                          {search
                            ? "Try a different search."
                            : "Add your first task to get started."}
                        </p>
                      </div>
                    ) : (
                      <div className="app-recent-list">
                        {recentTasks.map((task) => (
                          <button
                            key={task.id}
                            className="app-recent-item"
                            onClick={() => setPage("tasks")}
                          >
                            <span
                              className={`app-recent-check ${
                                task.is_completed ? "done" : ""
                              }`}
                            >
                              {task.is_completed ? "✓" : ""}
                            </span>

                            <span
                              className={`app-recent-title ${
                                task.is_completed ? "done" : ""
                              }`}
                            >
                              {task.title}
                            </span>

                            <span className="app-recent-status">
                              {task.is_completed ? "Completed" : "Pending"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </section>

                  <div className="app-dashboard-bottom">
                    <button
                      className="app-primary-button"
                      onClick={() => setModalOpen(true)}
                    >
                      ＋ Add a new task
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="tasks"
                  className="app-page"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  {todos.length === 0 ? (
                    <div className="app-empty app-tasks-empty">
                      <span>✦</span>
                      <h3>No tasks yet</h3>
                      <p>Add your first task to get started.</p>
                      <button
                        className="app-primary-button"
                        onClick={() => setModalOpen(true)}
                      >
                        ＋ Add task
                      </button>
                    </div>
                  ) : (
                    <div className="app-task-sections">
                      {activeTasks.length > 0 && (
                        <section>
                          <div className="app-section-heading">
                            <h2>To do</h2>
                            <span>{activeTasks.length}</span>
                          </div>

                          <Reorder.Group
                            axis="y"
                            values={activeTasks}
                            onReorder={handleReorder}
                            className="app-task-list"
                          >
                            <AnimatePresence initial={false}>
                              {activeTasks.map((todo) => (
                                <TaskItem
                                  key={todo.id}
                                  todo={todo}
                                  onToggle={toggleTodo}
                                  onDelete={deleteTodo}
                                  onEdit={fetchTasks}
                                  onDueDate={changeDueDate}
                                  onError={showError}
                                />
                              ))}
                            </AnimatePresence>
                          </Reorder.Group>
                        </section>
                      )}

                      {completedTasks.length > 0 && (
                        <section className="app-completed-section">
                          <div className="app-section-heading">
                            <h2>Completed</h2>
                            <span>{completedTasks.length}</span>
                          </div>

                          <Reorder.Group
                            axis="y"
                            values={completedTasks}
                            onReorder={() => {}}
                            className="app-task-list"
                          >
                            <AnimatePresence initial={false}>
                              {completedTasks.map((todo) => (
                                <TaskItem
                                  key={todo.id}
                                  todo={todo}
                                  onToggle={toggleTodo}
                                  onDelete={deleteTodo}
                                  onEdit={fetchTasks}
                                  onDueDate={changeDueDate}
                                  onError={showError}
                                />
                              ))}
                            </AnimatePresence>
                          </Reorder.Group>
                        </section>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          )}

          <footer className="app-footer">
            Shared with your team · Changes sync automatically
          </footer>
        </section>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="app-mobile-nav">
        <button
          className={page === "tasks" ? "active" : ""}
          onClick={() => setPage("tasks")}
        >
          <span>☷</span>
          <small>Tasks</small>
        </button>

        <button
          className="app-mobile-add"
          onClick={() => setModalOpen(true)}
          aria-label="Add task"
        >
          <span>＋</span>
        </button>

        <button
          className={page === "dashboard" ? "active" : ""}
          onClick={() => setPage("dashboard")}
        >
          <span>⌂</span>
          <small>Dashboard</small>
        </button>
      </nav>

      {/* Add task modal */}
      <AnimatePresence>
        {modalOpen && (
          <motion.div
            className="app-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !adding) {
                setModalOpen(false);
              }
            }}
          >
            <motion.form
              className="app-add-modal"
              onSubmit={addTask}
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.98 }}
              transition={{ duration: 0.2 }}
            >
              <div className="app-modal-heading">
                <div>
                  <p className="app-eyebrow">NEW TASK</p>
                  <h2>Add a task</h2>
                  <p>Create a task for your shared workspace.</p>
                </div>

                <button
                  type="button"
                  className="app-modal-close"
                  onClick={() => setModalOpen(false)}
                  disabled={adding}
                  aria-label="Close modal"
                >
                  ×
                </button>
              </div>

              <label htmlFor="new-task-title">Task name</label>
              <input
                id="new-task-title"
                className="app-modal-input"
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="What needs to be done?"
                maxLength={200}
                autoFocus
                required
              />

              <label htmlFor="new-task-date">
                Due date <span>(optional)</span>
              </label>
              <input
                id="new-task-date"
                className="app-modal-input"
                type="date"
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
              />

              <div className="app-modal-actions">
                <button
                  type="button"
                  className="app-modal-cancel"
                  onClick={() => setModalOpen(false)}
                  disabled={adding}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="app-modal-submit"
                  disabled={adding || !newTask.trim()}
                >
                  {adding ? "Adding..." : "Add task"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}