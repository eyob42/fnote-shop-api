import { Module } from '@nestjs/common';
import { WriteOffsService } from './write-offs.service';
import { WriteOffsController } from './write-offs.controller';

@Module({
  controllers: [WriteOffsController],
  providers: [WriteOffsService],
})
export class WriteOffsModule {}
