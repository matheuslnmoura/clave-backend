import type { ValidationResult } from 'joi';
import { signUpBodySchema, loginBodySchema, type SignUpBodyInterface } from '../../schema/schema';

describe('User schemas', () => {
  it('validates a correct sign up payload', () => {
    const validationResult = signUpBodySchema.validate({
      name: 'John Doe',
      email: 'john.doe@example.com',
      password: 'StrongPassword123',
      phone: '1234567890',
      birthdate: new Date('1990-01-01T00:00:00.000Z')
    }) as unknown as ValidationResult<SignUpBodyInterface>;

    expect(validationResult.error).toBeUndefined();
    expect(validationResult.value).toMatchObject({
      name: 'John Doe',
      email: 'john.doe@example.com'
    });
  });

  it('requires all fields for sign up body', () => {
    const { error } = signUpBodySchema.validate({
      name: 'John Doe',
      email: 'john.doe@example.com'
    } as unknown, { abortEarly: false });

    expect(error).toBeDefined();
    expect(error?.details.map((detail) => detail.path.join('.'))).toEqual(expect.arrayContaining([ 'password', 'phone', 'birthdate' ]));
  });

  it('validates a correct login payload', () => {
    const validationResult = loginBodySchema.validate({
      email: 'john.doe@example.com',
      password: 'StrongPassword123'
    });

    expect(validationResult.error).toBeUndefined();
    expect(validationResult.value).toEqual({
      email: 'john.doe@example.com',
      password: 'StrongPassword123'
    });
  });

  it('requires email and password for login', () => {
    const { error } = loginBodySchema.validate({}, { abortEarly: false });

    expect(error).toBeDefined();
    expect(error?.details.map((detail) => detail.path.join('.'))).toEqual(expect.arrayContaining([ 'email', 'password' ]));
  });
});

