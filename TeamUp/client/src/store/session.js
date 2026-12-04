import { create } from 'zustand';

export const useSession = create(() => ({ user: null, accessToken: null, demo: false }));

// Call from Member 1's login/refresh flow and pass null on logout.
export function setTeamUpSession(session) {
  useSession.setState({
    user: session?.user ?? null,
    accessToken: session?.accessToken ?? null,
    demo: session?.demo === true,
  });
}

export function bindTeamUpSession(authStore) {
  const sync = ({ user, accessToken }) => {
    const id = user?.id ?? user?._id;
    setTeamUpSession(id && accessToken ? { user: { ...user, id }, accessToken } : null);
  };
  sync(authStore.getState());
  const unsubscribe = authStore.subscribe(sync);
  return () => {
    unsubscribe();
    setTeamUpSession(null);
  };
}
