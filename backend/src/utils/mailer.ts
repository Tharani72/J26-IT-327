import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

export const sendOTPEmail = async (toEmail: string, otp: string) => {
  // 🟢 Console එකේ අනිවාර්යයෙන්ම Print කරයි
  console.log(`\n==================================================`);
  console.log(`🔐 [OMNISIGN OTP] Email: ${toEmail} | OTP CODE: ${otp}`);
  console.log(`==================================================\n`);

  try {
    // .env එකේ සැබෑ අගයන් ඇත්නම් පමණක් Gmail හරහා යැවීමට උත්සාහ කරයි
    if (process.env.EMAIL_USER && process.env.EMAIL_PASS && process.env.EMAIL_USER !== 'your_email@gmail.com') {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_PASS,
        },
      });

      await transporter.sendMail({
        from: `"OmniSign SL" <${process.env.EMAIL_USER}>`,
        to: toEmail,
        subject: 'OmniSign SL - Verification Code (OTP)',
        html: `
          <div style="font-family: Arial, sans-serif; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px; max-width: 500px;">
            <h2 style="color: #2563eb;">OmniSign SL සත්‍යාපන කේතය</h2>
            <p>ඔබගේ ගිණුම තහවුරු කරගැනීම සඳහා පහත OTP කේතය ඇතුළත් කරන්න:</p>
            <div style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #1e3a8a; background: #eff6ff; padding: 12px; text-align: center; border-radius: 8px;">
              ${otp}
            </div>
            <p style="color: #64748b; font-size: 13px; margin-top: 15px;">මෙම කේතය වලංගු වන්නේ විනාඩි 10ක් පමණි.</p>
          </div>
        `,
      });
    }
    return true;
  } catch (error) {
    console.error('Email send warning (Using Console OTP):', error);
    return true; // Mail යැවීම Fail වුවත් Terminal එකෙන් OTP එක බලාගත හැකි බැවින් flow එක නතර නොවේ
  }
};