import { accountError, accountResponse, consumeAccountStarter } from "@/lib/account/accountServer";
import { admitPaymentRequest, paymentLimitResponse } from "@/lib/subscription/paymentRequestLimit";

// 첫 무료 저장을 기기에 끝낸 뒤 한 번 부른다. 계정당 1회이고 서버 시계로 적는다.
export async function POST(request) {
  if (!admitPaymentRequest("account-starter", request)) return paymentLimitResponse();
  try {
    return accountResponse(await consumeAccountStarter(request));
  } catch (error) { return accountError(error); }
}
