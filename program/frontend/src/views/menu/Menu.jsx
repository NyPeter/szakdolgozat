import { useState, useEffect } from 'react';
import { Alert, Button, Container } from 'react-bootstrap';
import { Link, useLocation } from 'react-router';
import { checkSession } from '../../session';
import { disconnectSocket } from '../../socket';
import './Menu.css';

/**
 * The main menu: login and registration, or the pages for logged-in users.
 *
 * @returns {object} The menu page.
 */
export const Menu = () => {
  const [token, setToken] = useState(() => localStorage.getItem('accessToken'));
  const isLoggedIn = !!token;
  const [isAdmin, setIsAdmin] = useState(false);
  const location = useLocation();
  const [message, setMessage] = useState(location.state?.message);

  useEffect(() => {
    if (!token) return;
    checkSession().then((session) => {
      if (session.ended) {
        setToken(null);
        setMessage(session.message);
      }
      setIsAdmin(!!session.user?.isAdmin);
    });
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
          {message && (
            <Alert variant="danger" dismissible onClose={() => setMessage(null)}>
              {message}
            </Alert>
          )}
          <Button as={Link} to="/Login"variant="success" className="menu-button">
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
            <Button as={Link} to="/Admin" variant="warning" className="menu-button">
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
