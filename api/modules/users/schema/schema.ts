import Joi from 'joi';
import type { UserInterface } from '../../../models/user-model';

export interface SignUpBodyInterface {
  name: UserInterface['name'];
  email: UserInterface['contacts']['email'];
  password: string;
  phone?: UserInterface['contacts']['phone'];
}

export const signUpBodySchema: Joi.ObjectSchema<SignUpBodyInterface> = Joi.object<SignUpBodyInterface>({
  name: Joi.string().required(),
  email: Joi.string().email().required(),
  password: Joi.string().required(),
  phone: Joi.string()
});

export interface LoginBodyInterface extends Pick<SignUpBodyInterface, 'email'| 'password'> {}

export const loginBodySchema: Joi.ObjectSchema<LoginBodyInterface> = Joi.object<LoginBodyInterface>({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

