import { useEffect, useState } from "react";
import "./App.css";

const API_URL = "https://todo-mongodb-heroku-deploy-6c2aec743af7.herokuapp.com/todos";

function toTodo(item) {
  return {
    id: String(item._id),
    text: typeof item?.text === "string" ? item.text : "",
    done: item?.done === true,
  };
}

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...options.headers,
      },
    });
  } catch {
    throw new Error("Could not reach the todo server.");
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data.error || "The todo server could not complete that request.",
    );
  }
  return data;
}

function App() {
  const [todos, setTodos] = useState([]);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editText, setEditText] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState("");

  async function loadTodos() {
    setLoading(true);
    setError("");
    try {
      const items = await request("");
      setTodos(items.map(toTodo).filter((todo) => todo.text));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let ignore = false;

    request("")
      .then((items) => {
        if (ignore) return;
        setTodos(items.map(toTodo).filter((todo) => todo.text));
      })
      .catch((err) => {
        if (!ignore) setError(err.message);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, []);

  async function addTodo(event) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) {
      setError("text is required");
      return;
    }
    if (pending) return;

    setPending("add");
    setError("");
    try {
      const created = await request("", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      setTodos((current) => [...current, toTodo(created)]);
      setDraft("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  function startEdit(todo) {
    setEditingId(todo.id);
    setEditText(todo.text);
    setError("");
  }

  function cancelEdit() {
    setEditingId(null);
    setEditText("");
  }

  async function saveEdit(event) {
    event.preventDefault();
    const text = editText.trim();
    const id = editingId;
    if (!text) {
      setError("text is required");
      return;
    }
    if (!id || pending) return;

    const current = todos.find((todo) => todo.id === id);
    if (current && current.text === text) {
      cancelEdit();
      return;
    }

    setPending(`save:${id}`);
    setError("");
    try {
      const updated = await request(`/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ text }),
      });
      const next = toTodo(updated);
      setTodos((items) =>
        items.map((todo) => (todo.id === next.id ? next : todo)),
      );
      cancelEdit();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function removeTodo(id) {
    if (pending) return;
    setPending(`delete:${id}`);
    setError("");
    try {
      await request(`/${id}`, { method: "DELETE" });
      setTodos((items) => items.filter((todo) => todo.id !== id));
      if (editingId === id) cancelEdit();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function toggleDone(todo) {
    if (pending) return;
    setPending(`toggle:${todo.id}`);
    setError("");
    try {
      const updated = await request(`/${todo.id}`, {
        method: "PATCH",
        body: JSON.stringify({ done: !todo.done }),
      });
      const next = toTodo(updated);
      setTodos((items) =>
        items.map((item) => (item.id === next.id ? next : item)),
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  const openCount = todos.filter((todo) => !todo.done).length;
  const summary = loading
    ? "Loading tasks…"
    : todos.length === 0
      ? "No tasks yet"
      : openCount === 0
        ? "All caught up"
        : `${openCount} open · ${todos.length - openCount} done`;

  return (
    <main className="app">
      <header className="header">
        <p className="eyebrow">A short list</p>
        <h1>To-do</h1>
        <p className="summary" aria-live="polite">
          {summary}
        </p>
        {error ? (
          <p className="status" role="alert">
            {error}
          </p>
        ) : null}
      </header>

      <form className="add-form" onSubmit={addTodo}>
        <label className="sr-only" htmlFor="new-todo">
          New task
        </label>
        <input
          id="new-todo"
          type="text"
          name="task"
          placeholder="What needs doing?"
          maxLength={200}
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" disabled={pending === "add"}>
          {pending === "add" ? "Adding…" : "Add"}
        </button>
      </form>

      {loading ? null : todos.length === 0 ? (
        <p className="empty">Add a task above to start the list.</p>
      ) : (
        <ul className="list" aria-label="Tasks">
          {todos.map((todo) => {
            const editing = editingId === todo.id;
            const saving = pending === `save:${todo.id}`;
            const deleting = pending === `delete:${todo.id}`;
            const toggling = pending === `toggle:${todo.id}`;
            return (
              <li
                key={todo.id}
                className={todo.done ? "item is-done" : "item"}
              >
                <input
                  className="check"
                  type="checkbox"
                  checked={todo.done}
                  disabled={toggling}
                  aria-label={`Mark "${todo.text}" ${todo.done ? "not done" : "done"}`}
                  onChange={() => toggleDone(todo)}
                />
                {editing ? (
                  <form className="edit-form" onSubmit={saveEdit}>
                    <input
                      className="edit-input"
                      type="text"
                      value={editText}
                      maxLength={200}
                      aria-label="Edit task"
                      autoFocus
                      onChange={(event) => setEditText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") cancelEdit();
                      }}
                    />
                    <div className="item-actions">
                      <button type="submit" disabled={saving}>
                        {saving ? "Saving…" : "Save"}
                      </button>
                      <button type="button" onClick={cancelEdit} disabled={saving}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p className="task-text">{todo.text}</p>
                    <div className="item-actions">
                      <button type="button" onClick={() => startEdit(todo)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="delete"
                        disabled={deleting}
                        onClick={() => removeTodo(todo.id)}
                      >
                        {deleting ? "Deleting…" : "Delete"}
                      </button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {error && !loading && todos.length === 0 ? (
        <button type="button" className="retry" onClick={loadTodos}>
          Try again
        </button>
      ) : null}
    </main>
  );
}

export default App;
