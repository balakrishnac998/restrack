import { z, type ZodType } from 'zod';

export const toProviderJsonSchema = (schema: ZodType): Record<string, unknown> => {
  const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(schema, { target: 'draft-2020-12' }) as Record<
    string,
    unknown
  >;
  return jsonSchema;
};
