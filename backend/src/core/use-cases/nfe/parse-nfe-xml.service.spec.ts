import { BadRequestException } from '@nestjs/common';
import { validate } from 'class-validator';
import {
  MAX_NFE_XML_LENGTH,
  ParseNfeXmlService,
} from './parse-nfe-xml.service';
import { ProcessNfeDto } from '../../../infrastructure/http/dtos/process-nfe.dto';

function buildValidNfeXml(descricao = 'Produto Teste'): string {
  const chave = '1'.repeat(44);
  return `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc>
  <NFe>
    <infNFe Id="NFe${chave}">
      <ide><nNF>123</nNF><serie>1</serie><dhEmi>2026-07-01T10:00:00Z</dhEmi></ide>
      <emit><CNPJ>12345678000199</CNPJ></emit>
      <det>
        <prod>
          <cProd>SKU-001</cProd>
          <xProd>${descricao}</xProd>
          <qCom>10</qCom>
          <vUnCom>5.50</vUnCom>
          <vProd>55.00</vProd>
        </prod>
      </det>
      <total><ICMSTot><vNF>55.00</vNF></ICMSTot></total>
    </infNFe>
  </NFe>
</nfeProc>`;
}

describe('ParseNfeXmlService & ProcessNfeDto (Hardening XML T-013)', () => {
  let service: ParseNfeXmlService;

  beforeEach(() => {
    service = new ParseNfeXmlService();
  });

  it('nao deve expandir entidades XML (processEntities: false)', () => {
    const chave = '2'.repeat(44);
    const xmlWithEntity = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE nfeProc [
  <!ENTITY boom "EXPANDED_SECRET_PAYLOAD">
]>
<nfeProc>
  <NFe>
    <infNFe Id="NFe${chave}">
      <ide><nNF>1</nNF><serie>1</serie><dhEmi>2026-07-01T10:00:00Z</dhEmi></ide>
      <emit><CNPJ>12345678000199</CNPJ></emit>
      <det>
        <prod>
          <cProd>SKU-ENT</cProd>
          <xProd>&boom;</xProd>
          <qCom>1</qCom>
          <vUnCom>10</vUnCom>
          <vProd>10</vProd>
        </prod>
      </det>
      <total><ICMSTot><vNF>10</vNF></ICMSTot></total>
    </infNFe>
  </NFe>
</nfeProc>`;

    const result = service.parse(xmlWithEntity);

    expect(result.itens[0].descricao).toBe('&boom;');
    expect(result.itens[0].descricao).not.toContain('EXPANDED_SECRET_PAYLOAD');
  });

  it('deve rejeitar XML acima de MAX_NFE_XML_LENGTH com BadRequestException antes do parse', () => {
    const oversizedXml = '<x>'.padEnd(MAX_NFE_XML_LENGTH + 1, 'a');

    expect(() => service.parse(oversizedXml)).toThrow(BadRequestException);
    expect(() => service.parse(oversizedXml)).toThrow(
      `XML da NF-e excede o limite máximo permitido (${MAX_NFE_XML_LENGTH} caracteres).`,
    );
  });

  it('ProcessNfeDto deve rejeitar xmlContent acima de MAX_NFE_XML_LENGTH via @MaxLength', async () => {
    const dto = new ProcessNfeDto();
    dto.xmlContent = 'a'.repeat(MAX_NFE_XML_LENGTH + 1);

    const errors = await validate(dto);

    expect(errors).toHaveLength(1);
    expect(errors[0].property).toBe('xmlContent');
    expect(errors[0].constraints?.maxLength).toBeDefined();
  });

  it('ProcessNfeDto deve aceitar xmlContent dentro do limite MAX_NFE_XML_LENGTH', async () => {
    const dto = new ProcessNfeDto();
    dto.xmlContent = buildValidNfeXml();

    const errors = await validate(dto);

    expect(errors).toHaveLength(0);
  });

  it('T-027: deve preservar quantidades decimais (qCom) em kg (12.500, 0.250, 1.375) e tratar qCom invalido como 0', () => {
    const chave = '3'.repeat(44);
    const xmlDecimal = `<?xml version="1.0" encoding="UTF-8"?>
<nfeProc>
  <NFe>
    <infNFe Id="NFe${chave}">
      <ide><nNF>456</nNF><serie>1</serie><dhEmi>2026-12-17T10:00:00Z</dhEmi></ide>
      <emit><CNPJ>12345678000199</CNPJ></emit>
      <det>
        <prod>
          <cProd>PIG-001</cProd>
          <xProd>Pigmento Azul 12.5kg</xProd>
          <qCom>12.500</qCom>
          <vUnCom>40.00</vUnCom>
          <vProd>500.00</vProd>
        </prod>
      </det>
      <det>
        <prod>
          <cProd>PIG-002</cProd>
          <xProd>Pigmento Amarelo 0.25kg</xProd>
          <qCom>0.250</qCom>
          <vUnCom>80.00</vUnCom>
          <vProd>20.00</vProd>
        </prod>
      </det>
      <det>
        <prod>
          <cProd>PIG-003</cProd>
          <xProd>Pigmento Vermelho 1.375kg</xProd>
          <qCom>1.375</qCom>
          <vUnCom>100.00</vUnCom>
          <vProd>137.50</vProd>
        </prod>
      </det>
      <det>
        <prod>
          <cProd>PIG-ERR</cProd>
          <xProd>Pigmento qCom invalido</xProd>
          <qCom>abc</qCom>
          <vUnCom>10.00</vUnCom>
          <vProd>0.00</vProd>
        </prod>
      </det>
      <total><ICMSTot><vNF>657.50</vNF></ICMSTot></total>
    </infNFe>
  </NFe>
</nfeProc>`;

    const result = service.parse(xmlDecimal);

    expect(result.itens).toHaveLength(4);
    expect(result.itens[0].quantidade).toBe(12.5);
    expect(result.itens[1].quantidade).toBe(0.25);
    expect(result.itens[2].quantidade).toBe(1.375);
    expect(result.itens[3].quantidade).toBe(0);
  });
});
