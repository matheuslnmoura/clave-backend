import type { Application } from 'express';
import AuthController from './controller';
import RequestSchemaMiddleware from '../../middlewares/request-middlewares/request-schema-middleware';
import { loginBodySchema, signUpBodySchema } from './schema/schema';
import BaseClass from '../../base/base-class/base-class';

class AuthRoutes extends BaseClass {
  controller: AuthController;

  constructor() {
    super();
    this.controller = new AuthController();
  }

  authRoutes(app: Application): void {
    const basePath = `${this.config.app.baseRoute}/auth`;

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

export default AuthRoutes;