import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_NFE_XML_LENGTH } from '../../../core/use-cases/nfe/parse-nfe-xml.service';

export class ProcessNfeDto {
  @IsString()
  @IsNotEmpty({ message: 'O conteúdo XML da NF-e é obrigatório.' })
  @MaxLength(MAX_NFE_XML_LENGTH, {
    message: 'O conteúdo XML da NF-e excede o limite máximo permitido.',
  })
  xmlContent: string;
}
