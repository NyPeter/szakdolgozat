const { faker } = require('@faker-js/faker');
const {
  User, Game, Chat, GameUser,
} = require('../models');

module.exports = {
  up: async () => {
    const users = [];
    const games = [];
    const chats = [];
    const gameUsers = [];

    users.push({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'admin123',
      avatarURL: '/uploads/default_avatar.jpg',
      isAdmin: true,
      suspendedUntil: null,
      mutedUntil: null,
    });

    for (let i = 0; i < 30; i++) {
      users.push({
        name: faker.person.fullName(),
        email: faker.internet.email(),
        password: faker.internet.password({ length: 10 }),
        avatarURL: '/uploads/default_avatar.jpg',
        isAdmin: false,
        suspendedUntil: null,
        mutedUntil: null,
      });
    }

    const insertedUsers = await User.bulkCreate(users, { returning: true });

    // Only finished games: server.js deletes waiting and started games at
    // startup, so seeded ones would never show up in the app.
    const gameParticipants = [];
    for (let i = 0; i < 10; i++) {
      const owner = faker.helpers.arrayElement(insertedUsers);
      const others = faker.helpers.arrayElements(
        insertedUsers.filter((user) => user.id !== owner.id),
        faker.number.int({ min: 1, max: 5 }),
      );
      const participants = [owner, ...others];
      gameParticipants.push(participants);
      games.push({
        status: 'finished',
        ownerID: owner.id,
        winnerID: faker.helpers.arrayElement(participants).id,
      });
    }

    const insertedGames = await Game.bulkCreate(games, { returning: true });

    insertedGames.forEach((game, index) => {
      const participants = gameParticipants[index];
      participants.forEach((user) => {
        gameUsers.push({
          gameID: game.id,
          userID: user.id,
          isSurrendered: false,
        });
      });
      for (let i = 0; i < 20; i++) {
        chats.push({
          message: faker.lorem.sentence(),
          userID: faker.helpers.arrayElement(participants).id,
          gameID: game.id,
        });
      }
    });

    await GameUser.bulkCreate(gameUsers);
    await Chat.bulkCreate(chats);
  },

  down: async (queryInterface) => {
    await queryInterface.bulkDelete('Chats', null, {});
    await queryInterface.bulkDelete('GameUsers', null, {});
    await queryInterface.bulkDelete('Games', null, {});
    await queryInterface.bulkDelete('Users', null, {});
  },
};
