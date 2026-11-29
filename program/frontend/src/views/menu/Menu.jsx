import { useState, useEffect } from 'react';
import { Button, Container } from 'react-bootstrap';
import { Link } from 'react-router';
import axios from 'axios';
import { disconnectSocket } from '../../socket';
import './Menu.css';

const api = import.meta.env.VITE_API_URL || 'http://localhost:4000';

/**
 * The main menu: login and registration, or the pages for logged-in users.
 *
 * @returns {object} The menu page.
 */
export const Menu = () => {
  const [token, setToken] = useState(() => localStorage.getItem('accessToken'));
  const isLoggedIn = !!token;
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (!token) return;
    axios
      .get(`${api}/user`, { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => setIsAdmin(!!res.data.user?.isAdmin))
      .catch(() => {});
  }, [token]);

  const logOut = () => {
    localStorage.removeItem('accessToken');
    disconnectSocket();
    setToken(null);
    setIsAdmin(false);
  };

  return (
    <Container fluid className="menu-container">
      <h1 className="menu-title">Römi</h1>

      {!isLoggedIn && (
        <>
          <Button as={Link} to="/Login" variant="success" className="menu-button">
            Belépés
          </Button>
          <Button as={Link} to="/Register" variant="success" className="menu-button">
            Regisztráció
          </Button>
        </>
      )}
      {isLoggedIn && (
        <>
          <Button as={Link} to="/Games" variant="success" className="menu-button">
            Szobák
          </Button>
          <Button as={Link} to="/LeaderBoard" variant="success" className="menu-button">
            Ranglista
          </Button>
          <Button as={Link} to="/Profile" variant="success" className="menu-button">
            Profil
          </Button>
          {isAdmin && (
            <Button as={Link} to="/Admin" variant="outline-warning" className="menu-button">
              Admin
            </Button>
          )}
          <Button variant="outline-success" onClick={logOut} className="menu-button">
            Kijelentkezés
          </Button>
        </>
      )}
    </Container>
  );
};
