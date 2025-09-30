import BaseClass from '../../../base/base-class/base-class';
import UserModel, { type UserInterface, type UserModelInterface } from '../../../models/user-model';

export interface FindByIdAndUpdateParams {
  userId: Pick<UserInterface, 'userId'>['userId'];
  updateData: Partial<UserInterface>;
}

class UserRepository extends BaseClass {
  protected model: typeof UserModel;
  constructor() {
    super();
    this.model = UserModel;
  }

  async findByEmail({ email }: { email: string }): Promise<UserModelInterface | null> {
    return this.model.findOne({ 'contacts.email':  email });
  }

  async findById({ userId }: Pick<UserInterface, 'userId'>): Promise<UserModelInterface | null> {
    return this.model.findOne({ userId });
  }

  async create({ user }: { user: UserInterface }): Promise<UserModelInterface> {
    return this.model.create(user);
  }

  async findByIdAndUpdate({ userId, updateData }: FindByIdAndUpdateParams): Promise<UserModelInterface> {
    const updatedUser = await this.model.findOneAndUpdate(
      { userId },
      { $set: updateData },
      { new: true }
    ).exec();
    return updatedUser as UserModelInterface;
  }

}
export default UserRepository;