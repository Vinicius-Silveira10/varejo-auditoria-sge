import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ExecutePutawayDto } from './execute-putaway.dto';
import { AddressController } from '../controllers/address.controller';
import { AuditController } from '../controllers/audit.controller';
import { Role, ROLES_KEY } from '../../security/roles.decorator';

describe('T-039: ExecutePutawayDto e RBAC explícito em AddressController / AuditController', () => {
  it('deve aceitar quantidade decimal em kg até 3 casas decimais', async () => {
    const dto = plainToInstance(ExecutePutawayDto, {
      loteId: 10,
      enderecoDestinoId: 5,
      quantidade: 12.375,
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('deve rejeitar quantidade <= 0, mais de 3 casas decimais ou IDs inválidos', async () => {
    const invalidZero = plainToInstance(ExecutePutawayDto, {
      loteId: 10,
      enderecoDestinoId: 5,
      quantidade: 0,
    });
    expect((await validate(invalidZero)).length).toBeGreaterThan(0);

    const invalidDecimals = plainToInstance(ExecutePutawayDto, {
      loteId: 10,
      enderecoDestinoId: 5,
      quantidade: 1.2345,
    });
    expect((await validate(invalidDecimals)).length).toBeGreaterThan(0);

    const invalidId = plainToInstance(ExecutePutawayDto, {
      loteId: -1,
      enderecoDestinoId: 5,
      quantidade: 2.5,
    });
    expect((await validate(invalidId)).length).toBeGreaterThan(0);
  });

  it('deve exigir @Roles explícito em AddressController e AuditController', () => {
    const getRoles = (proto: object, methodName: string): unknown => {
      const descriptor = Object.getOwnPropertyDescriptor(proto, methodName);
      return Reflect.getMetadata(ROLES_KEY, descriptor?.value as object);
    };

    expect(getRoles(AddressController.prototype, 'registerAddress')).toEqual([
      Role.GESTOR,
      Role.ADMIN,
    ]);
    expect(getRoles(AddressController.prototype, 'disableAddress')).toEqual([
      Role.GESTOR,
      Role.ADMIN,
    ]);
    expect(getRoles(AddressController.prototype, 'suggestPutaway')).toEqual([
      Role.OPERADOR,
      Role.GESTOR,
      Role.ADMIN,
    ]);
    expect(getRoles(AuditController.prototype, 'verifyAll')).toEqual([
      Role.OPERADOR,
      Role.GESTOR,
      Role.ADMIN,
    ]);
  });
});
