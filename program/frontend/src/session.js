import axios from 'axios';
import { disconnectSocket } from './socket';

const api = import.meta.env.VITE_API_URL || 'http://localhost:4000';

/**
 * Asks the server whether the saved token still works, and logs the user out
 * if it does not (suspended or deleted account, invalid token). When the server
 * cannot be reached, the user stays logged in.
 *
 * @returns {Promise<object>} `{ user }`, `{ ended: true, message }` (the message
 *   only for a suspended user), or `{}` when the server could not answer.
 */
export async function checkSession() {
  const token = localStorage.getItem('accessToken');
  if (!token) return { ended: true };

  try {
    const { data } = await axios.get(`${api}/user`, { headers: { Authorization: `Bearer ${token}` } });
    return { user: data.user };
  } catch (err) {
    const status = err.response?.status;
    if (status !== 401 && status !== 403) return {};

    // Another tab may have logged in with a new token since the request was sent.
    if (localStorage.getItem('accessToken') === token) {
      localStorage.removeItem('accessToken');
      disconnectSocket();
    }
    return { ended: true, message: status === 403 ? err.response.data.message : null };
  }
}
