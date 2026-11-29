import { useCallback, useEffect, useState } from 'react';
import { Button, Container, Table } from 'react-bootstrap';
import { Link } from 'react-router';
import './LeaderBoard.css';
import axios from 'axios';

/**
 * Players ranked by games won, 10 per page.
 *
 * @returns {object} The page.
 */
export const LeaderBoard = () => {
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);

  const loadData = useCallback(async (p) => {
    const api = import.meta.env.VITE_API_URL || 'http://localhost:4000';

    try {
      const token = localStorage.getItem('accessToken');

      const { data } = await axios.get(
        `${api}/leaderboard/${p}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      setRows(data.rows);
      setCount(data.count);
    } catch (err) {
      console.error('Leaderboard error:', err);
    }
  }, []);

  useEffect(() => {
    loadData(page);
  }, [page, loadData]);

  const nextPage = () => {
    if (page * 10 < count) setPage(page + 1);
  };

  const prevPage = () => {
    if (page > 1) setPage(page - 1);
  };

  return (
    <Container fluid className="leaderboard-container">
      <div className="page-header">
        <Button as={Link} to="/" variant="secondary" className="page-header-btn">
          Vissza a Menübe
        </Button>
        <h1 className="leaderboard-title">Ranglista</h1>
        <div className="page-header-btn page-header-spacer" />
      </div>

      <Table bordered hover variant="dark" className="leaderboard-table">
        <thead>
          <tr>
            <th>#</th>
            <th>Név</th>
            <th>Megnyert Játékok</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: 10 }, (_, index) => {
            const user = rows[index];
            if (!user) {
              return (
                <tr key={`empty-${index}`}>
                  <td>&nbsp;</td>
                  <td />
                  <td />
                </tr>
              );
            }
            return (
              <tr key={user.id}>
                <td>{(page - 1) * 10 + index + 1}</td>
                <td>{user.name}</td>
                <td>{user.gamesWon}</td>
              </tr>
            );
          })}
        </tbody>
      </Table>

      <div className="leaderboard-pagination">
        <Button
          variant="success"
          onClick={prevPage}
          disabled={page === 1}
          className="leaderboard-btn"
        >
          Előző
        </Button>

        <span className="leaderboard-page">Oldal: {page}</span>

        <Button
          variant="success"
          onClick={nextPage}
          disabled={page * 10 >= count}
          className="leaderboard-btn"
        >
          Következő
        </Button>
      </div>
    </Container>
  );
};
