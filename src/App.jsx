
import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import TodoList from "./components/TodoList";

const profiles = [
  { id: "mayur", name: "Mayur", initials: "M" },
  { id: "omkar", name: "Omkar", initials: "O" },
  { id: "pranay", name: "Pranay", initials: "P" },
];

export default function App() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);

  const [selectedProfile, setSelectedProfile] = useState(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session);
        setLoading(false);
      }
    );

    return () => listener.subscription.unsubscribe();
  }, []);

  function selectProfile(profile) {
    setSelectedProfile(profile);
    setPin("");
    setError("");
  }

  function goBack() {
    setSelectedProfile(null);
    setPin("");
    setError("");
  }

  async function handleLogin(e) {
    e.preventDefault();

    if (pin.length !== 4 || loggingIn) return;

    setLoggingIn(true);
    setError("");

    try {
      const { data, error: functionError } =
        await supabase.functions.invoke("profile-login", {
          body: {
            profileId: selectedProfile.id,
            pin,
          },
        });

      if (functionError) {
        throw new Error(
          functionError.message || "Unable to verify PIN."
        );
      }

      if (!data?.token_hash) {
        throw new Error(data?.error || "Invalid login response.");
      }

      const { error: authError } = await supabase.auth.verifyOtp({
        token_hash: data.token_hash,
        type: "magiclink",
      });

      if (authError) {
        throw new Error("Login failed. Please try again.");
      }

      setPin("");
    } catch (err) {
      setError(
        err.message === "Failed to fetch"
          ? "Connection failed. Please try again."
          : err.message || "Something went wrong."
      );
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setSelectedProfile(null);
    setPin("");
    setError("");
  }

  if (loading) {
    return <div className="auth-loading">Loading...</div>;
  }

  if (session) {
    return (
      <TodoList
        user={session.user}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <div className="auth-page">
      <div className="profile-login-card">

        {!selectedProfile ? (
          <>
            <div className="profile-heading">
              <p className="eyebrow">MOP TODO</p>
              <h1>With great <b>Tasks</b> comes great responsibility.</h1>
              <p className="auth-subtitle">
                Select your profile to continue.
              </p>
            </div>

            <div className="profile-list">
              {profiles.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  className="profile-option"
                  onClick={() => selectProfile(profile)}
                >
                  <span className="profile-avatar">
                    {profile.initials}
                  </span>

                  <span className="profile-name">
                    {profile.name}
                  </span>

                  <span className="profile-arrow">→</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <button
              type="button"
              className="profile-back"
              onClick={goBack}
              disabled={loggingIn}
            >
              ← Back to profiles
            </button>

            <div className="pin-heading">
              <div className="profile-avatar pin-avatar">
                {selectedProfile.initials}
              </div>

              <p className="eyebrow">WELCOME BACK</p>
              <h1>{selectedProfile.name}</h1>
              <p className="auth-subtitle">
                Enter your 4-digit PIN to continue.
              </p>
            </div>

            <form onSubmit={handleLogin}>
              <label htmlFor="profile-pin">Your PIN</label>

              <input
                id="profile-pin"
                className="profile-pin-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                placeholder="••••"
                value={pin}
                onChange={(e) => {
                  setPin(
                    e.target.value.replace(/\D/g, "").slice(0, 4)
                  );
                  setError("");
                }}
                maxLength={4}
                autoFocus
                required
              />

              {error && (
                <p className="auth-error">{error}</p>
              )}

              <button
                type="submit"
                disabled={pin.length !== 4 || loggingIn}
              >
                {loggingIn ? "Verifying..." : "Continue"}
              </button>
            </form>
          </>
        )}

      </div>
    </div>
  );
}
