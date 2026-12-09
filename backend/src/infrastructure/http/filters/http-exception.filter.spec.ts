import { ArgumentsHost, HttpStatus, Logger } from '@nestjs/common';
import { GlobalExceptionFilter } from './http-exception.filter';
import { getErrorMessage } from '../utils/error.util';
import {
  ConflictException,
  DomainException,
  NotFoundException,
} from '../../../core/exceptions/domain.exception';

function createMockHost(): {
  host: ArgumentsHost;
  statusMock: jest.Mock;
  jsonMock: jest.Mock;
} {
  const jsonMock = jest.fn();
  const statusMock = jest.fn().mockReturnValue({ json: jsonMock });
  const response = { status: statusMock };
  const request = { url: '/test-route', method: 'POST' };

  const host = {
    switchToHttp: () => ({
      getResponse: () => response,
      getRequest: () => request,
    }),
  } as unknown as ArgumentsHost;

  return { host, statusMock, jsonMock };
}

describe('getErrorMessage & GlobalExceptionFilter (T-013)', () => {
  let filter: GlobalExceptionFilter;

  beforeEach(() => {
    filter = new GlobalExceptionFilter();
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('getErrorMessage', () => {
    it('deve extrair mensagem de Error, string e objeto com message string', () => {
      expect(getErrorMessage(new Error('erro padrao'))).toBe('erro padrao');
      expect(getErrorMessage('erro string')).toBe('erro string');
      expect(getErrorMessage({ message: 'erro objeto' })).toBe('erro objeto');
    });

    it('deve retornar string vazia para null, undefined, numero e objeto sem message string', () => {
      expect(getErrorMessage(null)).toBe('');
      expect(getErrorMessage(undefined)).toBe('');
      expect(getErrorMessage(42)).toBe('');
      expect(getErrorMessage({ code: 'E_FAIL' })).toBe('');
      expect(getErrorMessage({ message: 123 })).toBe('');
    });
  });

  describe('GlobalExceptionFilter — erros nao-Error sem TypeError', () => {
    it.each([
      ['string pura', 'falha crua', 'falha crua'],
      ['null', null, 'Internal server error'],
      ['undefined', undefined, 'Internal server error'],
      ['objeto com message', { message: 'msg custom' }, 'msg custom'],
      ['objeto arbitrario', { foo: 'bar' }, 'Internal server error'],
    ])(
      'deve responder 500 de forma segura quando exception for %s',
      (_label, thrownValue, expectedMessage) => {
        const { host, statusMock, jsonMock } = createMockHost();

        expect(() => filter.catch(thrownValue, host)).not.toThrow();
        expect(statusMock).toHaveBeenCalledWith(
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
        expect(jsonMock).toHaveBeenCalledWith(
          expect.objectContaining({
            statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
            path: '/test-route',
            method: 'POST',
            message: expectedMessage,
          }),
        );
      },
    );

    it('deve preservar mapeamento de DomainException (400), NotFoundException (404) e ConflictException (409)', () => {
      const domainCase = createMockHost();
      filter.catch(new DomainException('RN-TEST-001'), domainCase.host);
      expect(domainCase.statusMock).toHaveBeenCalledWith(
        HttpStatus.BAD_REQUEST,
      );

      const notFoundCase = createMockHost();
      filter.catch(new NotFoundException('Nao encontrado'), notFoundCase.host);
      expect(notFoundCase.statusMock).toHaveBeenCalledWith(
        HttpStatus.NOT_FOUND,
      );

      const conflictCase = createMockHost();
      filter.catch(new ConflictException('Conflito'), conflictCase.host);
      expect(conflictCase.statusMock).toHaveBeenCalledWith(HttpStatus.CONFLICT);
    });
  });
});
