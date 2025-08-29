const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail", // O un altro provider (es: smtp.strato.de, Sendinblue, Mailgun, ecc.)
  auth: {
    user: "stefi_c.dev@icloud.com",
    pass: "Stif.1503" // Usa password app o token SMTP
  }
});

function inviaEmail(destinatario, oggetto, contenutoHTML) {
  return transporter.sendMail({
    from: '"MyShop" <stefi_c.dev@icloud.com>',
    to: destinatario,
    subject: oggetto,
    html: contenutoHTML
  });
}

module.exports = { inviaEmail };