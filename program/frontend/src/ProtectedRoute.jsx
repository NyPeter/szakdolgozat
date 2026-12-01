import { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { checkSession } from './session';
import { getSocket } from './socket';

/**
 * Shows the page only to a user the server accepts, otherwise goes to the main
 * menu. Checks again when the page changes or the server closes the connection.
 *
 * @param {object} props - Component props.
 * @param {object} props.children - The protected page.
 * @returns {object|null} The page, a redirect, or nothing while loading.
 */
export const ProtectedRoute = ({ children }) => {
  const { pathname } = useLocation();
  const [session, setSession] = useState(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const result = await checkSession();
      if (active) setSession(result);
    };
    check();

    const socket = getSocket();
    const onDisconnect = (reason) => { if (reason === 'io server disconnect') check(); };
    // A refused connection is not retried, a lost one is (socket.active).
    const onConnectError = () => { if (!socket.active) check(); };
    socket?.on('disconnect', onDisconnect);
    socket?.on('connect_error', onConnectError);

    return () => {
      active = false;
      socket?.off('disconnect', onDisconnect);
      socket?.off('connect_error', onConnectError);
    };
  }, [pathname]);

  if (!session) return null;
  if (session.ended) return <Navigate to="/" replace state={{ message: session.message }} />;
  return children;
};
