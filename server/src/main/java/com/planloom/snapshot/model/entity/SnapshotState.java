package com.planloom.snapshot.model.entity;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
public class SnapshotState {
    @TableId(type = IdType.INPUT)
    private Long id;
    private Long updatedAt;
}
