import type { Application } from 'express';
import UsersController from './controller';
import { fileURLToPath } from 'url';
import BaseRoute from '../../base/base-route/base-route';
import RequestSchemaMiddleware from '../../middlewares/request-middlewares/request-schema-middleware';
import { loginBodySchema, signUpBodySchema } from './schema/schema';

class UserRoutes extends BaseRoute {
  controller: UsersController;

  constructor() {
    super();
    this.controller = new UsersController();
  }

  userRoutes(app: Application): void {
    const basePath = this.getBasePath(fileURLToPath(import.meta.url));

    app.get(`${basePath}/user-info`, this.controller.getUserInfo.bind(this.controller));

    app.post(`${basePath}/signup`,
      new RequestSchemaMiddleware({ bodySchema: signUpBodySchema }).validate(),
      this.controller.signUp.bind(this.controller)
    );

    app.post(`${basePath}/login`,
      new RequestSchemaMiddleware({ bodySchema: loginBodySchema }).validate(),
      this.controller.login.bind(this.controller)
    );

    app.get(`${basePath}/refresh`, this.controller.refreshToken.bind(this.controller));

    app.get(`${basePath}/logout`, this.controller.logout.bind(this.controller));

    app.get(`${basePath}/logout-all`, this.controller.logoutFromAllDevices.bind(this.controller));
  }
}

export default UserRoutes;