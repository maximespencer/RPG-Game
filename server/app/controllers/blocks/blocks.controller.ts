import { UserId } from '@app/decorators/user-id.decorator';
import { SupabaseAuthGuard } from '@app/guards/supabase-auth.guard';
import { BlocksService } from '@app/services/blocks/blocks.service';
import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';

@ApiTags('Blocking')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard)
@Controller('friends/blocks')
export class BlocksController {
    constructor(private readonly blocks: BlocksService) {}

    @Get()
    list(@UserId() userId: string) {
        return this.blocks.list(userId);
    }

    @Put(':targetId')
    @HttpCode(HttpStatus.NO_CONTENT)
    block(@UserId() userId: string, @Param('targetId', new ParseUUIDPipe()) targetId: string) {
        return this.blocks.block(userId, targetId);
    }

    @Delete(':targetId')
    @HttpCode(HttpStatus.NO_CONTENT)
    unblock(@UserId() userId: string, @Param('targetId', new ParseUUIDPipe()) targetId: string) {
        return this.blocks.unblock(userId, targetId);
    }
}
