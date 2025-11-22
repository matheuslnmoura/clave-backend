import type { Application } from 'express';
import UsersController from './controller';
import BaseClass from '../../base/base-class/base-class';

class UserRoutes extends BaseClass {
  controller: UsersController;

  constructor() {
    super();
    this.controller = new UsersController();
  }

  userRoutes(app: Application): void {
    const basePath = `${this.config.app.baseRoute}/users`;

    app.get(`${basePath}/user-info`, this.controller.getUserInfo.bind(this.controller));
  }
}

export default UserRoutes;