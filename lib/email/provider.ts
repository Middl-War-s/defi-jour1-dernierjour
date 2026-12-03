
import nodemailer from "nodemailer";

export type EmailProvider = "ethereal" | "brevo";

function requireEnv(name: string): string {
    const value = process.env[name];

    if (!value) {
        throw new Error(`Missing environment variable: ${name}`);
    }

    return value;
}

export function getEmailProvider(): EmailProvider {
    const provider = process.env.EMAIL_PROVIDER ?? "ethereal";

    if (provider !== "ethereal" && provider !== "brevo") {
        throw new Error("Invalid EMAIL_PROVIDER");
    }

    return provider;
}

export function createEmailProvider() {
    const provider = getEmailProvider();
    const prefix = provider.toUpperCase();

    const host = requireEnv(`${prefix}_SMTP_HOST`);
    const port = Number(requireEnv(`${prefix}_SMTP_PORT`));
    const user = requireEnv(`${prefix}_SMTP_USER`);
    const pass = requireEnv(`${prefix}_SMTP_PASS`);
    const from = requireEnv(`${prefix}_MAIL_FROM`);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error("Invalid SMTP port");
    }

    const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port !== 465,
        auth: {
            user,
            pass,
        },
    });

    return {
        provider,
        transporter,
        from,
        testRecipient: provider === "ethereal" ? user : null,
    };
}
