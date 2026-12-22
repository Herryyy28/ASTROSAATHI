import { Controller, Post, Get, Body, Req, UseGuards } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { AuthGuard } from '../auth/auth.guard';

class CreateOrderDto {
  planId!: string;
}

class VerifyPaymentDto {
  orderId!: string;
  paymentId!: string;
  signature!: string;
}

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  /// Public subscription catalog (1m ₹49, 3m ₹199, 1y ₹499).
  @Get('plans')
  getPlans() {
    return this.paymentsService.getPlans();
  }

  @Get('my-subscription')
  @UseGuards(AuthGuard)
  async getMySubscription(@Req() req: any) {
    return this.paymentsService.getMySubscription(req.user.uid);
  }

  @Get('ledger')
  @UseGuards(AuthGuard)
  async getLedger(@Req() req: any) {
    return this.paymentsService.getLedger(req.user.uid);
  }

  @Post('create-order')
  @UseGuards(AuthGuard)
  async createOrder(@Req() req: any, @Body() dto: CreateOrderDto) {
    return this.paymentsService.createOrder(dto?.planId, {
      uid: req.user.uid,
      email: req.user.email,
      phoneNumber: req.user.phoneNumber,
      name: req.user.name,
    });
  }

  @Post('verify-signature')
  @UseGuards(AuthGuard)
  async verifySignature(@Req() req: any, @Body() dto: VerifyPaymentDto) {
    return this.paymentsService.verifyPaymentSignature(
      dto?.orderId,
      dto?.paymentId,
      dto?.signature,
      {
        uid: req.user.uid,
        email: req.user.email,
        phoneNumber: req.user.phoneNumber,
        name: req.user.name,
      },
    );
  }
}
