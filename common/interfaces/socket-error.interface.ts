import { SocketErrorCode } from "@common/enums/socket-error-codes.enum";

export interface SocketError {
  code: SocketErrorCode;     
  message: string;   
}
