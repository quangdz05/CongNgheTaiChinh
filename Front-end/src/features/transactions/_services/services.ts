import {
  api,
  post,
  type Evaluation,
  type FraudReport,
} from "../../../shared/services/api";
export const analyzeTransaction = (request: unknown) =>
  post<Evaluation>("/transactions", request);
export const getTransaction = (id: string) =>
  api<Evaluation>("/transactions/" + id);
export const reportFraud = (
  id: string,
  body: {
    source: string;
    reference: string;
    notes: string;
    reportedAt: string;
  },
) => post<FraudReport>(`/transactions/${id}/fraud-reports`, body);
