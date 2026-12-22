import report from '../../../../tests/report.json';
export function GET(){return Response.json(report,{headers:{'Content-Disposition':'attachment; filename="isaquito-evaluation.json"'}})}
