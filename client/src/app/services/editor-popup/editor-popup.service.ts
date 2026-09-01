import { Injectable, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { EditorPopupContentComponent } from '@app/components/editor-popup/editor-popup-content.component';
import { SessionStorageKeys } from '@app/enums/session-storage-keys.enum';
import { MapStorageService } from '@app/services/map-storage/map-storage.service';
import { BoardSize } from '@common/enums/board-size.enum';
import { GameType } from '@common/enums/game-type.enum';
import { take } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class EditorPopupService {

  readonly boardSize = signal<BoardSize | null>(null);
  readonly gameType = signal<GameType | null>(null);

  constructor(
    private mapStorageService: MapStorageService,
    private dialog: MatDialog,
    private router: Router
  ) {}

  /**
   * Handles opening and after closing events of pop up
   */
  openDialog(): void {
    const dialogRef = this.dialog.open(EditorPopupContentComponent, {
      height: 'auto',
      width: '400px',
    });

    dialogRef.afterClosed()
    .pipe(take(1))
    .subscribe(choices => {
      if (choices) {
        this.boardSize.set(choices.boardSize);
        this.gameType.set(choices.gameType);

        this.mapStorageService.setBoard(choices.boardSize);
        this.mapStorageService.setGameType(choices.gameType);

        sessionStorage.setItem(SessionStorageKeys.FromInitialPage, 'true');
        this.router.navigate(['edition/new']);
      }
    });
  }
}
