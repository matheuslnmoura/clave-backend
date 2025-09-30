import { Schema, model, type Document } from 'mongoose';

export interface UserInterface {
  name: string;
  userId: string;
  passwordHash: string;
  contacts: {
    email: string;
    phone?: string;
  };
  refreshTokensHash?: string[];
}

export interface UserModelInterface extends UserInterface, Document {};

const UserSchema = new Schema<UserModelInterface>({
  name: { type: String, required: true },
  userId: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true },
  contacts: {
    email: { type: String, required: true, unique: true },
    phone: { type: String }
  },
  refreshTokensHash: { type: [ String ] }
}, {
  timestamps: true,
  collection: 'users'
});

const UserModel = model<UserModelInterface>('User', UserSchema);

export default UserModel;