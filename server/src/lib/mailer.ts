import nodemailer, { type Transporter } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
}

export interface Mailer {
  /** Om mejlen verkligen når kunden. Annars ska sidan inte påstå det. */
  readonly delivers: boolean;
  send(mail: Mail): Promise<void>;
}

/** Skriver ut mejlen i terminalen. Används när ingen SMTP-server är inställd. */
export class ConsoleMailer implements Mailer {
  readonly delivers = false;
  async send(mail: Mail) {
    console.log(`\n✉️  Till: ${mail.to}\n   Ämne: ${mail.subject}\n\n${mail.text.replace(/^/gm, '   ')}\n`);
  }
}

/** I drift utan SMTP. Skriver inte ut innehållet, eftersom loggarna då skulle fyllas med personuppgifter. */
export class NoMailer implements Mailer {
  readonly delivers = false;
  async send(mail: Mail) {
    console.log(`Mejl skickades inte (SMTP_URL saknas): ${mail.subject}`);
  }
}

/** Sparar mejlen i en lista. Används i tester. */
export class MemoryMailer implements Mailer {
  readonly delivers = true;
  sent: Mail[] = [];
  async send(mail: Mail) {
    this.sent.push(mail);
  }
}

export class SmtpMailer implements Mailer {
  readonly delivers = true;
  private transport: Transporter;
  constructor(
    url: string,
    private from: string
  ) {
    this.transport = nodemailer.createTransport(url);
  }
  async send(mail: Mail) {
    await this.transport.sendMail({ from: this.from, ...mail });
  }
}

export function mailerFromEnv(env = process.env): Mailer {
  if (env.SMTP_URL) return new SmtpMailer(env.SMTP_URL, env.MAIL_FROM ?? 'Salongen <noreply@example.com>');
  return env.NODE_ENV === 'production' ? new NoMailer() : new ConsoleMailer();
}
