export enum ResumeMime {
  Pdf = 'application/pdf',
  Docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  Text = 'text/plain',
}

export enum ResumeExtension {
  Pdf = '.pdf',
  Docx = '.docx',
  Text = '.txt',
}

export const RESUME_ACCEPT = [...Object.values(ResumeMime), ...Object.values(ResumeExtension)].join(',');
