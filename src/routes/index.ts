import { SettingsRoutes } from './../modules/settings/settings.routes';
import { NotificationRoutes } from './../modules/notification/notification.routes';
import { UserRoutes } from './../modules/user/user.route';
import { AuthRoutes } from './../modules/auth/auth.routes';
import express from 'express';
import { ChatRoutes } from '../modules/chat/chat.routes';
import { MessageRoutes } from '../modules/message/message.routes';

const router = express.Router();

const apiRoutes = [
  {
    path: '/auth',
    route: AuthRoutes,
  },
  {
    path: '/users',
    route: UserRoutes,
  },
  {
    path: '/chats',
    route: ChatRoutes,
  },
  {
    path: '/messages',
    route: MessageRoutes,
  },
  {
    path: '/notifications',
    route: NotificationRoutes,
  },
  {
    path: '/settings',
    route: SettingsRoutes,
  },
];

apiRoutes.forEach(route => router.use(route.path, route.route));

export default router;
