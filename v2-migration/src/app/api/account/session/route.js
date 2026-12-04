import { accountsEnabled, readAccount, logoutAccount, accountResponse, accountError } from "@/lib/account/accountServer";
import { accountEntitlement, starterSaveAvailable } from "@/lib/account/archiveContract";
import { mailEnabled } from "@/lib/account/accountMail";
import { passwordLoginsEnabled } from "@/lib/account/passwordLogin";
export async function GET(request) {
  try { const account = await readAccount(request); return accountResponse({ enabled: accountsEnabled(), signupRestricted: process.env.ACCOUNT_ALLOWED_EMAILS !== undefined, mailEnabled: mailEnabled(), passwordLoginEnabled: passwordLoginsEnabled(), account: account ? { id: account.id, email: account.email, starterAvailable: starterSaveAvailable(account) && !accountEntitlement(account), serviceReminders: account.service_reminders === true, sourceCurrency: ["KRW", "USD"].includes(account.source_currency) ? account.source_currency : null } : null, entitlement: accountEntitlement(account) }); }
  catch (error) { return accountError(error); }
}
export async function DELETE(request) { try { return await logoutAccount(request); } catch (error) { return accountError(error); } }
