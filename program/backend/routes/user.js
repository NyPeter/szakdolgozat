const fs = require('fs');
const path = require('path');
const db = require('../models');
const uploadsDir = require('../utils/uploadsDir');

const {
  Game, GameUser, Chat, sequelize,
} = db;
const { Op } = db.Sequelize;
const { describeUserError } = require('../utils/userErrors');
const msg = require('../utils/messages');
const { leaveWaitingRooms, getGameState } = require('../socket/lobbyHandlers');

module.exports = async (fastify) => {
  fastify.get('/user', { onRequest: [fastify.auth] }, async (request, reply) => {
    reply.send({ user: request.currentUser });
  });

  // Finished games only: a waiting or running game has no result yet.
  fastify.get('/user/stats', { onRequest: [fastify.auth] }, async (request, reply) => {
    const user = request.currentUser;
    const [gamesPlayed, gamesWon] = await Promise.all([
      user.countGamesPlayed({ where: { status: 'finished' } }),
      user.countGamesWon(),
    ]);
    reply.send({ gamesPlayed, gamesWon });
  });

  fastify.put('/user', { onRequest: [fastify.auth] }, async (request, reply) => {
    const { email, name } = request.body;
    const user = request.currentUser;
    try {
      await user.update({
        name: name ?? user.name,
        email: email ?? user.email,
      });
      return reply.send(user);
    } catch (err) {
      const { status, message } = describeUserError(err);
      return reply.status(status).send({ message });
    }
  });

  fastify.put('/user/password', { onRequest: [fastify.auth] }, async (request, reply) => {
    const { currentPassword, newPassword } = request.body;
    const user = request.currentUser;
    if (!currentPassword || !newPassword) {
      return reply.status(400).send({ message: msg.PASSWORDS_REQUIRED });
    }
    if (!(await user.comparePassword(currentPassword))) {
      return reply.status(401).send({ message: msg.WRONG_CURRENT_PASSWORD });
    }
    try {
      await user.update({ password: newPassword });
      return reply.send({ message: msg.PASSWORD_CHANGED });
    } catch (err) {
      const { status, message } = describeUserError(err);
      return reply.status(status).send({ message });
    }
  });

  fastify.delete('/user', { onRequest: [fastify.auth] }, async (request, reply) => {
    const { password } = request.body ?? {};
    const user = request.currentUser;
    const { id } = user;
    if (!password || !(await user.comparePassword(password))) {
      return reply.status(401).send({ message: msg.WRONG_PASSWORD });
    }

    // Seats of the user in running games. A seat that is not surrendered means
    // the others are still waiting for this player's turns.
    const runningSeats = await GameUser.findAll({
      where: { userID: id },
      include: [{ model: Game, where: { status: 'started' }, required: true }],
    });
    if (runningSeats.some((seat) => !seat.isSurrendered)) {
      return reply.status(409).send({ message: msg.ACTIVE_GAME });
    }

    try {
      const { io } = fastify;
      // Leave every waiting room like with "Kilépés": the room goes to the next
      // player, or is removed when nobody else is in it. Found in the database,
      // so a seat kept for a closed tab (leave timer) is included too.
      await leaveWaitingRooms(io, id);

      await sequelize.transaction(async (transaction) => {
        await Chat.destroy({ where: { userID: id }, transaction });
        await Game.update({ winnerID: null }, { where: { winnerID: id }, transaction });

        // A game must have an owner: hand it to another participant
        // (preferably one who is still playing), or remove it if there is none.
        const owned = await Game.findAll({ where: { ownerID: id }, transaction });
        /* eslint-disable no-await-in-loop -- a transaction runs its queries one at a time anyway */
        for (const game of owned) {
          const heir = await GameUser.findOne({
            where: { gameID: game.id, userID: { [Op.ne]: id } },
            order: [['isSurrendered', 'ASC'], ['createdAt', 'ASC']],
            transaction,
          });
          if (heir) await game.update({ ownerID: heir.userID }, { transaction });
          else await game.destroy({ transaction });
        }
        /* eslint-enable no-await-in-loop */

        await GameUser.destroy({ where: { userID: id }, transaction });
        await user.destroy({ transaction });
      });

      // The account is gone; what follows is cleanup that must not undo it.
      try {
        const files = await fs.promises.readdir(uploadsDir);
        const avatar = files.find((f) => f.startsWith(`avatar_${id}.`));
        if (avatar) await fs.promises.unlink(path.join(uploadsDir, avatar));
      } catch (err) {
        request.log.warn(err);
      }

      const sockets = (await io.fetchSockets()).filter((s) => s.user.id === id);
      sockets.forEach((s) => s.disconnect(true));

      // Running games the user had surrendered in: refresh the player list.
      await Promise.all(runningSeats.map(async (seat) => {
        const state = await getGameState(seat.gameID);
        if (state) io.to(`game:${seat.gameID}`).emit('game:update', state);
      }));

      return reply.status(204).send();
    } catch (err) {
      request.log.error(err);
      return reply.status(500).send({ message: msg.DELETE_FAILED });
    }
  });

  fastify.post('/user/avatar', { onRequest: [fastify.auth] }, async (request, reply) => {
    try {
      const data = await request.file();
      if (!data) {
        return reply.status(400).send({ message: msg.NO_FILE });
      }

      let fileBuffer;
      try {
        fileBuffer = await data.toBuffer();
      } catch (err) {
        if (err.code === 'FST_REQ_FILE_TOO_LARGE') {
          return reply.status(413).send({ message: msg.FILE_TOO_LARGE });
        }
        throw err;
      }

      const allowed = ['image/png', 'image/jpeg', 'image/jpg'];
      if (!allowed.includes(data.mimetype)) {
        return reply.status(400).send({ message: msg.INVALID_FILE_TYPE });
      }

      await fs.promises.mkdir(uploadsDir, { recursive: true });

      const user = request.currentUser;
      const ext = data.mimetype === 'image/png' ? 'png' : 'jpg';
      const fileName = `avatar_${user.id}.${ext}`;

      // The old avatar may have the other extension, so it is not overwritten.
      const files = await fs.promises.readdir(uploadsDir);
      const oldAvatar = files.find((f) => f.startsWith(`avatar_${user.id}.`));
      if (oldAvatar) {
        await fs.promises.unlink(path.join(uploadsDir, oldAvatar));
      }

      await fs.promises.writeFile(path.join(uploadsDir, fileName), fileBuffer);

      await user.update({
        avatarURL: `/uploads/${fileName}`,
      });

      return reply.send({ avatarURL: user.avatarURL });
    } catch (err) {
      request.log.error(err);
      return reply.status(500).send({ message: msg.UPLOAD_FAILED });
    }
  });
};

module.exports.autoPrefix = '/';
